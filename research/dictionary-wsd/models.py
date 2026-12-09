"""Score the same, fixed candidate inventory with local CPU models."""
import argparse
import hashlib
import json
from pathlib import Path
import random
import resource
import statistics
import time

import torch
import torch.nn.functional as F
from safetensors.torch import load_file
from transformers import AutoModel, ModernBertForMaskedLM, PreTrainedTokenizerFast

torch.set_num_threads(4)
torch.set_num_interop_threads(1)
NOTA = "__none__"
LIMIT = 2048


def now():
    return time.perf_counter() * 1000


def tokenizer(path):
    config = json.loads((path / "tokenizer_config.json").read_text())
    special = {name: config[name] for name in
               ("bos_token", "eos_token", "pad_token", "unk_token", "sep_token", "cls_token", "mask_token")
               if name in config}
    return PreTrainedTokenizerFast(tokenizer_file=str(path / "tokenizer.json"), **special)


class CompactAnswerModel(ModernBertForMaskedLM):
    """128-letter inference interface described in sign's pinned model card."""

    _tied_weights_keys = None

    def __init__(self, config):
        super().__init__(config)
        self.decoder = torch.nn.Linear(config.hidden_size, config.answer_vocab_size, bias=config.decoder_bias)

    def answer(self, batch, mask_id):
        mask = batch.input_ids.eq(mask_id)
        if not torch.all(mask.sum(dim=1).eq(1)):
            raise ValueError("Expected one answer mask per example")
        hidden = self.model(**batch).last_hidden_state[mask]
        return self.decoder(self.head(hidden))


class Reranker:
    def __init__(self, path, quantized):
        self.tokenizer = tokenizer(path)
        self.precision = "int8" if quantized else "fp32"
        self.ort = None
        if quantized:
            import onnxruntime as ort
            options = ort.SessionOptions()
            options.intra_op_num_threads = 4
            options.inter_op_num_threads = 1
            self.ort = ort.InferenceSession(path / "onnx/model_qint8_arm64.onnx",
                                           sess_options=options, providers=["CPUExecutionProvider"])
        else:
            self.encoder = AutoModel.from_pretrained(path, local_files_only=True, attn_implementation="eager").float().eval()
        self.dense = load_file(path / "2_Dense/model.safetensors")
        self.norm = load_file(path / "3_LayerNorm/model.safetensors")
        self.score = load_file(path / "4_Dense/model.safetensors")

    def __call__(self, marked, options):
        output=[]
        for start in range(0,len(options),12):
            chunk=options[start:start+12]
            t = self.tokenizer([marked] * len(chunk), [choice["gloss"] for choice in chunk],
                               padding=True, return_token_type_ids=False, return_tensors="pt")
            if t.input_ids.shape[1] > LIMIT:
                raise ValueError("Input over benchmark limit")
            if self.ort:
                feeds = {inp.name:t[inp.name].numpy() for inp in self.ort.get_inputs()}
                layers = torch.from_numpy(self.ort.run(None, feeds)[0])
            else:
                layers = self.encoder(**t).last_hidden_state
            pooled = layers[:,0]
            hidden = F.gelu(F.linear(pooled,self.dense["linear.weight"].float()))
            hidden = F.layer_norm(hidden,(hidden.shape[-1],),self.norm["norm.weight"].float(),self.norm["norm.bias"].float())
            logits = F.linear(hidden,self.score["linear.weight"].float(),self.score["linear.bias"].float())
            output.extend(zip((choice["id"] for choice in chunk),logits[:,0].tolist()))
        return output


class Specialized:
    def __init__(self,path):
        self.tokenizer = tokenizer(path)
        self.model = CompactAnswerModel.from_pretrained(path,local_files_only=True,attn_implementation="eager").float().eval()
        self.letters = json.loads((path/"answer_letters.json").read_text())["letters"]
        if len(self.letters)!=128 or self.letters[-1]!="а":
            raise ValueError("Unexpected answer alphabet")

    def __call__(self, marked, options):
        if len(options)>=len(self.letters):
            raise ValueError("Too many candidate glosses")
        lines = [f"{self.letters[index]}. {option['gloss']}" for index,option in enumerate(options)]
        prompt = "\n".join([marked,*lines,f"{self.letters[-1]}. none of the above","[unused0] [MASK]"])
        t = self.tokenizer([prompt],return_token_type_ids=False,return_tensors="pt")
        if t.input_ids.shape[1] > LIMIT:
            raise ValueError("Prompt over benchmark limit")
        logits = self.model.answer(t,self.tokenizer.mask_token_id)[0].tolist()
        return [(option["id"],logits[index]) for index,option in enumerate(options)] + [(NOTA,logits[-1])]


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("scratch",type=Path)
    p.add_argument("model",choices=("reranker-fp32","reranker-int8","specialized"))
    args=p.parse_args()
    scratch=args.scratch
    inputs=json.loads((scratch/"model-input.json").read_text())
    path=scratch/"models"/("wsd150" if args.model=="specialized" else "ettin17")
    t0=now()
    model=Specialized(path) if args.model=="specialized" else Reranker(path,args.model.endswith("int8"))
    initialization=now()-t0
    predictions={}
    bad=[]
    with torch.inference_mode():
        for row in inputs:
            options=row["candidates"]
            if not options:
                continue
            # Seeded option permutation is identical for the three inference paths.
            options=list(options)
            random.Random(row["id"]).shuffle(options)
            start=now()
            try:
                scores=sorted(model(row["marked"],options),key=lambda x:-x[1])
                predictions[row["id"]]={"scores":scores,"ms":now()-start}
            except (ValueError,RuntimeError) as error:
                bad.append([row["id"],type(error).__name__,str(error)[:160]])
            if len(predictions)%50==0:
                print(args.model,len(predictions),flush=True)
    sizes={}
    for file in path.rglob("*"):
        if file.is_file():
            sizes[str(file.relative_to(path))]=file.stat().st_size
    output=dict(model=args.model,threads=4,initializationMs=initialization,
        maxRssBytes=resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,predictions=predictions,errors=bad,assetBytes=sizes)
    (scratch/(args.model+".json")).write_text(json.dumps(output,indent=2)+"\n")
    times=[row["ms"] for row in predictions.values()]
    print(args.model,len(predictions),"errors",len(bad),"median ms",statistics.median(times) if times else None)


if __name__=="__main__":
    main()
