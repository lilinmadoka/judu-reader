"use strict";

/* begin asset revision */
const webBuild = {"revision":"fee57f61022419c7","assets":{"./icon-192.png":"sha256-9ItPcONybx1VkD3sgh9RrFZPsofBenWoV07RFpYQSGo=","./icon-512.png":"sha256-nsWCcdQxZSEMTZBb7qw4fLhvtw6Fz3eeiuggMJLJUjc=","./index.html":"sha256-5BLLC+nhDW40UmpfcPPXGweUgHGSqOATnM1MT9ZJU+c=","./install-web.js":"sha256-bCBCqdTwUOV9yvDSufjTHy6dBKQO1JxFdZ3dZ/Dtvts=","./manifest.webmanifest":"sha256-NAAtA6RPUMGl495swXA+M7BUvwuqa6F7SxJ9oCRHzSM=","./prototype-article-review.js":"sha256-e4Cuqdj/jV70zTKfNW6UpZXss7xo7epyop3A3MhfeZY=","./prototype-book-camera.js":"sha256-v7Ma4C9jYO4lzuVu4/cQRM0QT52HScf4x9lFJL1XH/o=","./prototype-book-italic.woff2":"sha256-xmR3P34dQtNjJqpFe+z3Z0I2Fox0z3106H5XeO92QPk=","./prototype-book-paper.jpg":"sha256-5ZPdIKSi6e5ceXFSFlYa60dpaW7kReJg5veEHyebR2Y=","./prototype-book-roman.woff2":"sha256-iGAzhBY9MBrr1b12mDKov+PJAE7CQXhBe5gX8K0yxjs=","./prototype-book-theme.css":"sha256-yx9LWOIVO1IPXGO5Rc8CY0qccaF/1mz7XlPRHHdk6gc=","./prototype-book-watermarks-a.jpg":"sha256-eunVEl1X0L0bq83Ybfvg2nHa3ijInZu+EbmRxoDvrJ0=","./prototype-book-watermarks-b.jpg":"sha256-OgSn9O4jIBWAytHe9Le/4Ufe36MpyMhqp+gsZ4cC+Bk=","./prototype-book-watermarks-c.jpg":"sha256-kHVXxNTz5o+YVlOyADZYv0zwav5Rz6mWycb2W62f6Gw=","./prototype-books.js":"sha256-mm2oAGU+TGd1uy7zsCbv9WPKAygAgy0PlZ/KnFo1IpI=","./prototype-cet4-data.js":"sha256-jrKBEVY03FRHtWhYU/Q6kEwkrRvBCY2hHIHrd/ltpCQ=","./prototype-desktop-update.js":"sha256-sB5mryfk81tfHT7GQsvJHU+8AouLrwL2WYcmCHQdH2c=","./prototype-dictionary-data.js":"sha256-w5K93SnlMQ59OZ5IS8WkFj1JjcpNUM5DOIgbrL8tmv4=","./prototype-dictionary.js":"sha256-V0q9jNOMf8Mg0tcOjVtQFqOIJsRU0mutgBDG8Bxzh+E=","./prototype-exam-vocabulary.js":"sha256-Gy0jUrSQRzKxF0u1LSrIv/lDzVhsakuLTm2Tg7bAgFQ=","./prototype-folios.js":"sha256-qFOn4zzZR3R8BTpfl/ZQqP4P2/EI14bMCFfkpXG8Bfk=","./prototype-fsrs.js":"sha256-htgpKRz8yjIgaPhmc2l62kwUuAGl5BXogJLjyLY8Lpw=","./prototype-glass-frost.webp":"sha256-mVcw0JC4fz11HcbbA/98y6t4U+R8BO2IL2cxA38cDx4=","./prototype-import-panel.js":"sha256-cfH1DCnDP9a3VWAj00r6VSJDJRSvIzxAalqdA/P6a1E=","./prototype-learning-state.js":"sha256-UmEosMwjHIJPW9KHD7BANpq/XgoSVhEi/IbnB/3yckg=","./prototype-lexicon-view.js":"sha256-5DaLeZsPVAh5Ig8egYob0dCPsk/2JSeUR6M/VoI+LCM=","./prototype-library-data.js":"sha256-A1lWe8K12PemAhRGSLJrK+dgRcdkkUIBNPilq2mR66w=","./prototype-library-view.js":"sha256-BIHblWtgEW4UbUHM64fwNKV/yZ6REa2/oC4GhuQ1e/M=","./prototype-library.js":"sha256-ST9IpTsnWK+GXuUKoFcX7vgrOEUw7HRdO8cMzqVJe2U=","./prototype-lookup-signal.js":"sha256-i7ACE+zgjZASEUO/n5I4OBl5q2EVtRWO+ttGkuXgicQ=","./prototype-motion.js":"sha256-sSEGz4uoG3qP3MQo9E3rnqr8BTliI3eLYo3M8DBHe/8=","./prototype-pronunciation.js":"sha256-Ku7/b/viYvC50g4n5NsUq8A+Rl9DqDtmT3afop7zR9U=","./prototype-reader-navigation.js":"sha256-yh60gbnAP50kguIWYiv8bw3LYz9qgNSHoNPGswM4OjU=","./prototype-reader-settings.js":"sha256-BHdi9A46/1oj7uqqc7QFRb08epHctWMcbJX3YBwdjFs=","./prototype-reader-start.js":"sha256-kpNEK7eOHaYJtgjgRYTWymBBqR090oYCOT/3sib3Ifk=","./prototype-reader.css":"sha256-d8M9860hgASbR85Lx7Ko/vJB95lRpG87GTE4xiEiZwg=","./prototype-reader.js":"sha256-9VrRTUXHaYY97Yr7qNYUDrZzFGHNhpZmZBfAc4Gpv1g=","./prototype-relax-courtyard-v2.webp":"sha256-dbQQlUo1eqf2oa6X2a/SAr+J9wgIfZwponUUs6UmRC4=","./prototype-relax-foliage.webp":"sha256-szru4EdxmW8iHpNEG7f1ca9PmgQwAcufkVZrfVR3Hvw=","./prototype-relax-lighthouse.webp":"sha256-EqqoKs+ahZUbxr8GyYed8jh5RVGBX7AJuGZwl+HFJBg=","./prototype-relax-mountain.webp":"sha256-MTTMR0FnO/Q1PF5n3A5KsCzRoqS3QaZyB+lNYV6rkOk=","./prototype-relax-rain.js":"sha256-yaQuuxSOJpe584s1bhVXewEjhuUAHLS/M4+2qEOOk5I=","./prototype-relax-scene.js":"sha256-1zeqjWe8NlUw3lFYUTdW0bgO8hbuJhHezx6ycTiwqKo=","./prototype-relax-view.js":"sha256-SYMQIvCsXw1eES10y/Rmk8zPd6av8v1lCQNm4Q/jSgE=","./prototype-review-catalog.js":"sha256-KXsa6eiyRemOUbE4CTRJzK8phOMRfmXgXswfYmh+w7M=","./prototype-review-memory.js":"sha256-MyugTUSgyf2XXDny3fROle5ZBXj6ebSScW2QtfDnDT8=","./prototype-study-clock.js":"sha256-zb1k2VskI1bdBJ/uygBx2IlmqFSvUyT1FWJyRDwX3vc=","./prototype-study-home.js":"sha256-zfsNcSzjVX8BHf5hbrLyfYk7ed5RUKDo2It2tqeWX3I=","./prototype-study-log.js":"sha256-XiO+/IC34ni4WZ03GUbTgvTTgZ4vlCVHcpo2t0Oy8yI=","./prototype-tape.js":"sha256-7YH86M2gCyJbgQxeHmSnP05wxrKp9UekO5R6sL7jH2o=","./prototype-transfer.js":"sha256-XS/BqyvEP8Q9x2dviHQIqSXdCbsdChe/PPqCArjY4GI=","./prototype-word-discrimination.js":"sha256-NfS/ZJkw5rpUQEXh/DPdy0O4wEPUDN8Nvr02yw/sItM=","./prototype-word-family.js":"sha256-lPbWoWxsNW0G7GT6hgNmwdXED1DPg6W96Y/GKaTgxX0=","./prototype-word-learning.js":"sha256-DT5HUmrNjcqTKjXz4vEMrLdbthUgXVrJxf6G4qMydLE=","./prototype-word-relations.js":"sha256-jlm2ANtpztAM+YfV1KS8p5O5p8hFdp0ox4nHkQ71O8M=","./导入说明.md":"sha256-6HjMT1hx2hv0kIymJQPaEYIFZiNx5XMeCQH36u9jdek=","./示例导入.json":"sha256-W4o60IDxq1qiBCdrXDVCd4Nlz8eE+cR3VOfe3XTjGx0="}};
/* end asset revision */

const scope = self.registration.scope;
const cachePrefix = "judu-reader:" + scope + ":";
const cacheName = cachePrefix + webBuild.revision;
const appPage = new URL("./index.html",scope).href;
const offlineVoice = new URL("./prototype-flite-0-1-1.js",scope).href;
const assets = new Map(Object.entries(webBuild.assets).map(([file,integrity]) => {
  const url = new URL(file,scope);
  const cacheKey = new URL(url);
  cacheKey.searchParams.set("judu-revision",integrity);
  return [url.href,{cacheKey:cacheKey.href,integrity}];
}));

self.addEventListener("install",(event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    const previous = (await caches.keys()).filter((key) => key.startsWith(cachePrefix) && key !== cacheName);
    await Promise.all([...assets].map(async ([url,{cacheKey,integrity}]) => {
      if (await cache.match(cacheKey)) return;
      for (const name of previous) {
        const existing = await (await caches.open(name)).match(cacheKey);
        if (existing) return cache.put(cacheKey,existing);
      }
      const response = await fetch(url,{cache:"reload",integrity});
      if (!response.ok) throw new Error("句读资源无法更新：" + url);
      await cache.put(cacheKey,response);
    }));
  })());
});

self.addEventListener("message",(event) => {
  if (event.data === "judu:activate-update") event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate",(event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith(cachePrefix) && key !== cacheName)
      .map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch",(event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  url.search = "";
  const navigation = request.mode === "navigate" && (url.href === scope || url.href === appPage);
  const asset = assets.get(navigation ? appPage : url.href);
  if (!asset && url.href === offlineVoice) {
    event.respondWith((async () => {
      const cache = await caches.open(cacheName);
      const saved = await cache.match(offlineVoice);
      if (saved) return saved;
      const response = await fetch(offlineVoice);
      if (response.ok) await cache.put(offlineVoice,response.clone());
      return response;
    })());
    return;
  }
  if (!asset) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    return (await cache.match(asset.cacheKey)) || fetch(request);
  })());
});
