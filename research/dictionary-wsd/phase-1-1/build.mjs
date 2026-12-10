import {readFile, writeFile, mkdir} from "node:fs/promises";
import {gzipSync} from "node:zlib";
import {fileURLToPath} from "node:url";
import {join} from "node:path";
import {build} from "esbuild";

const root = fileURLToPath(new URL("../../../",import.meta.url));
const study = fileURLToPath(new URL("./",import.meta.url));
const out = process.argv[2] || join(study,"dist");
const script = async (name,{minify=true,target="es2022"}={}) => (await build({
  entryPoints:[join(study,name)], bundle:true, minify, format:"iife",
  platform:"browser",target,write:false,
})).outputFiles[0].text;
const t=performance.now();
const [page,css,dictionary,entry,app,worker] = await Promise.all([
  readFile(join(study,"prototype.html"),"utf8"),
  readFile(join(study,"prototype.css"),"utf8"),
  readFile(join(root,"prototype-dictionary-data.js"),"utf8"),
  readFile(join(root,"prototype-dictionary.js"),"utf8"),
  script("prototype.mjs"),
  // The minified model bundle raises a WebKit call-stack error before its Worker starts.
  script("worker.mjs",{minify:false,target:"safari17"}),
]);
const sizes = value => ({raw:Buffer.byteLength(value),gzip:gzipSync(value).byteLength});
const safe = text => text.replace(/<\/script/gi,"<\\/script");
const shared = page.replace("<!-- style -->",()=>"<style>"+css+"</style>");
const inline = content => "<script>"+safe(content)+"</script>";
const dictionaryJS = dictionary+"\n"+entry;
const view=shared.replace("<!-- scripts -->",()=>'<script src="base-dictionary.js"></script><script src="prototype.js"></script>');
const offline=shared.replace("<!-- scripts -->",()=>inline(dictionaryJS)+"\n"+
  inline("window.wsdInlineWorker="+JSON.stringify(worker)+";")+"\n"+inline(app));
const stats={environment:{node:process.version,platform:process.platform,arch:process.arch},
  assets:{webPage:sizes(view),baseDictionary:sizes(dictionaryJS),prototypeUI:sizes(app),optionalWinkWorker:sizes(worker),
    fileBundle:sizes(offline)}, buildMs:performance.now()-t};
await mkdir(out,{recursive:true});
for(const [name,content] of Object.entries({"index.html":view,"offline.html":offline,"prototype.js":app,
  "worker.js":worker,"base-dictionary.js":dictionaryJS,"build-stats.json":JSON.stringify(stats,null,2)+"\n"})) {
  await writeFile(join(out,name),content);
}
console.log(JSON.stringify(stats));
