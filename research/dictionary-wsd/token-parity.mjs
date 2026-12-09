import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {Tokenizer} from "@huggingface/tokenizers";

const dir = join(process.argv[2], "browser-assets");
const read = async name => JSON.parse(await readFile(join(dir, name), "utf8"));
const [definition, config, cases] = await Promise.all([
  read("tokenizer.json"), read("tokenizer_config.json"), read("demo.json"),
]);
const tokenizer = new Tokenizer(definition, config);
const ids = Object.fromEntries(cases.map(row => [row.id, row.candidates.map(candidate =>
  tokenizer.encode(row.marked, {text_pair: candidate.gloss, add_special_tokens: true}).ids
)]));
console.log(JSON.stringify(ids));
