import {align, atSpans} from "./alignment.mjs";

let last;
self.onmessage = ({data:{id, source, spans, language}}) => {
  try {
    if (last?.source !== source || last.language !== language) last = {source, language, value:align(source, language)};
    self.postMessage({id, result:atSpans(source, spans, last.value)});
  } catch(error) {
    self.postMessage({id, result:{aligned:false, reason:"unavailable", diagnostic:error.name}});
  }
};
