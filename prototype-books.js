"use strict";

const defaultBookId = "cet4";
const coverColors = new Set(["green","wine","navy","brown"]);
const baseBook = {id:defaultBookId,title:"近五年四级阅读真题",subtitle:"选词填空 · 长篇匹配 · 仔细阅读",color:"green",cover:"",
  sections:[],positions:[],last:"",updatedAt:0};
const bookStorage = readingStorage + ".books.v1";
const customBookId = /^bk-[a-z0-9-]{4,64}$/;
const bookPicture = /^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/]+={0,2}$/i;

function decodeBooks(value) {
  const rows = Array.isArray(value?.books) ? value.books.slice(0,100) : [];
  const books = new Map([[defaultBookId,{...baseBook}]]);
  for (const book of rows) {
    if (!book || (book.id !== defaultBookId && !customBookId.test(book.id)) ||
        typeof book.title !== "string" || !book.title.trim()) continue;
    const used = new Set();
    const sections = book.id !== defaultBookId && Array.isArray(book.sections) ? book.sections.slice(0,500).flatMap((row) => {
      if (!row || !validReadingMaterialId(row.id) || used.has(row.id)) return [];
      used.add(row.id);
      return [{id:row.id,title:typeof row.title === "string" ? row.title.slice(0,100) : ""}];
    }) : [];
    const positions = decodeReadingPositions(book.positions).filter(([id]) =>
      book.id === defaultBookId || used.has(id));
    books.set(book.id,{id:book.id,title:book.title.trim().slice(0,60),
      subtitle:typeof book.subtitle === "string" ? book.subtitle.slice(0,90) : "",
      color:coverColors.has(book.color) ? book.color : "green",
      cover:typeof book.cover === "string" && book.cover.length <= 600000 && bookPicture.test(book.cover) ? book.cover : "",
      sections,positions,last:validReadingMaterialId(book.last) && (book.id === defaultBookId || used.has(book.last)) ? book.last : "",
      updatedAt:Number.isSafeInteger(book.updatedAt) ? book.updatedAt : 0});
  }
  return {books,active:books.has(value?.active) ? value.active : defaultBookId};
}

function createBooks() {
  const library = get("library"), shelf = get("bookshelf"), collection = get("book-collection");
  const edit = get("book-edit-dialog"), preview = get("book-import-preview");
  const sources = get("book-source-choices"), sourceSearch = get("book-source-search"), rows = get("book-section-order");
  const importInto = get("import-book-into");
  let state = decodeBooks(readLocal(bookStorage,null));
  let activeBook = state.active;
  let view = "shelf", browse = activeBook, useBooks = false, draft = null;
  let directoryPage = 0, directoryAnchor = "";

  function publishedPapers() {
    return [...catalogue.values()].sort((a,b) =>
      b.id.slice(0,12).localeCompare(a.id.slice(0,12)) || a.id.localeCompare(b.id));
  }

  function catalogueSections(examsOnly = false) {
    return publishedPapers().filter((paper) => !examsOnly || paper.id.startsWith("cet4_")).flatMap((paper) =>
      Object.entries(sectionInfo).flatMap(([key,info]) => {
        const section = paper.sections[key];
        if (!section) return [];
        const title = section.englishTitle || section.title || info.label;
        return [{id:paper.id+":"+key,title,description:paper.title + (key === "reading" ? "" : " · "+info.label)}];
      }));
  }

  function available(book) {
    if (!book) return [];
    if (book.id === defaultBookId) {
      const exams = catalogueSections(true);
      return exams.length ? exams : catalogueSections();
    }
    const known = new Map(catalogueSections().map((row) => [row.id,row]));
    return book.sections.flatMap((row) => {
      const heading = known.get(row.id);
      return heading ? [{...heading,title:row.title || heading.title}] : [];
    });
  }

  function snapshot() { return {active:state.active,books:[...state.books.values()]}; }

  function write(change) {
    const raw = readLocal(bookStorage,null);
    const next = decodeBooks(raw || snapshot());
    change(next);
    try {
      localStorage.setItem(bookStorage,JSON.stringify({active:next.active,books:[...next.books.values()]}));
      state = next;
      return true;
    } catch {
      return false;
    }
  }

  function storeBook(id,change) {
    return write((current) => {
      const previous = current.books.get(id);
      const next = change(previous);
      current.books.set(id,{...next,id,updatedAt:Date.now()});
    });
  }

  function addBookId() {
    return "bk-"+ (crypto.randomUUID?.() || Date.now().toString(36)+"-"+Math.random().toString(36).slice(2));
  }

  function resumeId(book) {
    if (!book) return "";
    if (book.last && getMaterial(book.last)) return book.last;
    if (book.id === defaultBookId && validReadingMaterialId(saved.last) && getMaterial(saved.last)) return saved.last;
    return available(book)[0]?.id || "";
  }

  function cover(node,book) {
    node.dataset.bookColor = book.color;
    node.style.setProperty("--custom-cover",book.cover ? 'url("' + book.cover + '")' : "none");
  }

  function renderShelf() {
    const list = get("bookshelf-list");
    list.innerHTML = [...state.books.values()].map((book) => {
      const count = available(book).length;
      const last = getMaterial(book.last || (book.id === defaultBookId ? saved.last || "" : ""));
      return '<article class="book-on-shelf"><button type="button" class="book-cover" data-cover-book="' + book.id + '">' +
        '<strong>' + esc(book.title) + '</strong>' + (book.subtitle ? '<small>' + esc(book.subtitle) + '</small>' : '') +
        '</button><div class="book-shelf-actions"><span>' + count + ' 篇</span>' +
        '<button type="button" class="ghost" data-resume-book="' + book.id + '"' + (resumeId(book) ? "" : " disabled") +
        '>续读</button></div>' + (last ? '<small>' + esc(last.exam+" · "+last.info.label) + '</small>' : '') + '</article>';
    }).join("");
    for (const node of list.querySelectorAll("[data-cover-book]")) cover(node,state.books.get(node.dataset.coverBook));
  }

  function renderCollection() {
    const book = state.books.get(browse);
    if (!book) return;
    const toc = view === "toc", coverButton = get("collection-cover"), contents = get("collection-contents");
    get("collection-title").textContent = book.title;
    get("collection-subtitle").textContent = book.subtitle;
    get("collection-subtitle").hidden = !book.subtitle;
    get("collection-resume").disabled = !resumeId(book);
    coverButton.hidden = toc;
    coverButton.querySelector("strong").textContent = book.title;
    cover(coverButton,book);
    contents.hidden = !toc || book.id === defaultBookId;
    if (contents.hidden) return;
    const entries = directorySlice(available(book),7);
    contents.innerHTML = entries.length ? '<h2>目录</h2><ol class="book-chapter-list">' + entries.map((row) => {
      const status = passageProgress(row.id);
      const pin = book.last === row.id ? '<small class="continue-tag">续读位置</small>' : "";
      return '<li><button class="ghost" type="button" data-chapter-id="' + row.id + '">' +
        '<span><b>' + esc(row.title) + '</b><small>' + esc(row.description) + '</small></span>' +
        '<span><small class="progress-tag" data-progress="' + status + '">' + progressLabels[status] +
        '</small><small class="article-review-tag" data-article-review-status="' + esc(row.id) + '"></small>' +
        pin + '</span></button></li>';
    }).join("") + '</ol>' : '<p>这本书还没有篇目。</p><button class="primary" type="button" data-add-book-chapters>从资料库选篇</button>';
  }

  function directorySlice(entries,size,identify = (row) => row.id) {
    const pages = Math.max(1,Math.ceil(entries.length/size));
    if (directoryAnchor) {
      const found = entries.findIndex((entry) => identify(entry) === directoryAnchor);
      if (found >= 0) directoryPage = Math.floor(found/size);
      directoryAnchor = "";
    }
    directoryPage = Math.min(directoryPage,pages-1);
    const nav = get("collection-pages");
    nav.hidden = pages <= 1;
    get("collection-folio").textContent = (directoryPage+1) + " / " + pages;
    nav.querySelector('[data-directory-step="-1"]').disabled = directoryPage === 0;
    nav.querySelector('[data-directory-step="1"]').disabled = directoryPage >= pages-1;
    return entries.slice(directoryPage*size,(directoryPage+1)*size);
  }

  function refresh() {
    library.dataset.bookLibrary = !useBooks ? "classic" : view === "toc" && browse === defaultBookId ? "exam-toc" : view;
    get("book-library-tabs").hidden = !useBooks;
    get("import-book-choice").hidden = !useBooks;
    shelf.hidden = !useBooks || view !== "shelf";
    collection.hidden = !useBooks || !["cover","toc"].includes(view);
    if (view !== "toc") get("collection-pages").hidden = true;
    if (shelf.hidden === false) renderShelf();
    if (collection.hidden === false) renderCollection();
    const before = importInto.value || "";
    importInto.innerHTML = '<option value="">全部资料</option><option value="new">新建书籍</option>' +
      [...state.books.values()].filter((book) => book.id !== defaultBookId).map((book) =>
        '<option value="' + book.id + '">' + esc(book.title) + '</option>').join("");
    importInto.value = state.books.has(before) || before === "new" ? before : "";
    for (const button of get("book-library-tabs").querySelectorAll("button")) {
      button.setAttribute("aria-pressed",String(button.dataset.libraryView === view));
    }
  }

  function show(next,bookId = browse,anchor = "") {
    view = next;
    browse = state.books.has(bookId) ? bookId : defaultBookId;
    directoryPage = 0;
    directoryAnchor = anchor;
    if (next === "toc" && browse !== defaultBookId) importInto.value = browse;
    if (next === "archive" || next === "shelf") importInto.value = "";
    if (next === "toc" && browse === defaultBookId) resetArchiveFilters();
    refresh();
    if (next === "toc" || next === "archive") renderLibrary();
  }

  function activate(id,materialId) {
    const chosen = state.books.has(id) ? id : defaultBookId;
    const saved = write((current) => {
      current.active = current.books.has(chosen) ? chosen : defaultBookId;
      const book = current.books.get(current.active);
      if (book.id !== defaultBookId && !book.sections.some((row) => row.id === materialId)) return;
      book.last = materialId;
      book.updatedAt = Date.now();
    });
    activeBook = saved ? state.active : chosen;
    if (!saved) flash("设备暂时无法保存书籍的续读位置。");
  }

  function resume(id) {
    const materialId = resumeId(state.books.get(id));
    if (materialId) openMaterial(materialId,{book:id});
  }

  function renderSources() {
    const query = sourceSearch.value.trim().toLowerCase();
    const included = new Set(draft.sections.map(({id}) => id));
    const matches = catalogueSections().filter((row) => !included.has(row.id) &&
      (row.title+" "+row.description).toLowerCase().includes(query));
    sources.innerHTML = matches.map((row) => '<option value="' + row.id + '">' +
      esc(row.description+" · "+row.title) + '</option>').join("");
    get("book-source-add").disabled = !matches.length || draft.sections.length >= 500;
  }

  function renderDraft() {
    const lookup = new Map(catalogueSections().map((row) => [row.id,row]));
    rows.innerHTML = draft.sections.map((row,index) => {
      const title = lookup.get(row.id)?.title || row.id;
      return '<li><label><span>' + esc(title) + '</span><input maxlength="100" data-chapter-name="' + index +
        '" value="' + esc(row.title) + '" placeholder="自定义章节名" aria-label="章节名称 ' + esc(title) +
        '"></label><div><button type="button" class="ghost" data-chapter-move="-1" data-row-index="' + index +
        '"' + (index === 0 ? ' disabled' : '') + ' aria-label="上移 ' + esc(title) + '">↑</button>' +
        '<button type="button" class="ghost" data-chapter-move="1" data-row-index="' + index +
        '"' + (index === draft.sections.length-1 ? ' disabled' : '') + ' aria-label="下移 ' + esc(title) + '">↓</button>' +
        '<button type="button" class="plain" data-chapter-remove="' + index + '" aria-label="从书中移出 ' +
        esc(title) + '">移出</button></div></li>';
    }).join("");
    get("edit-book-remove-image").hidden = !draft.cover;
    renderSources();
  }

  function editBook(id = "") {
    const book = state.books.get(id);
    draft = book ? {...book,sections:book.sections.map((row) => ({...row}))} :
      {id:"",title:"",subtitle:"",color:"green",cover:"",sections:[]};
    get("book-edit-title").textContent = id ? "编辑书籍" : "新建书籍";
    get("edit-book-name").value = draft.title;
    get("edit-book-subtitle").value = draft.subtitle;
    get("edit-book-color").value = draft.color;
    get("edit-book-image").value = "";
    get("book-edit-sections").hidden = id === defaultBookId;
    get("book-edit-message").textContent = "";
    sourceSearch.value = "";
    renderDraft();
    edit.showModal();
  }

  get("book-library-tabs").onclick = (event) => {
    const button = event.target.closest("[data-library-view]");
    if (button) show(button.dataset.libraryView);
  };
  get("book-create").onclick = () => editBook();
  get("collection-edit").onclick = () => editBook(browse);
  get("collection-resume").onclick = () => resume(browse);
  get("collection-cover").onclick = () => {
    const id = browse;
    playEffect(get("collection-cover"),[{transform:"perspective(800px) rotateY(0)"},
      {transform:"perspective(800px) rotateY(-62deg)",opacity:.34}],{
      duration:265,after:() => { if (browse === id && view === "cover") show("toc",id); },
    });
  };
  get("bookshelf-list").onclick = (event) => {
    const item = event.target.closest("[data-cover-book],[data-resume-book]");
    if (item?.dataset.coverBook) show("cover",item.dataset.coverBook);
    if (item?.dataset.resumeBook) resume(item.dataset.resumeBook);
  };
  get("collection-contents").onclick = (event) => {
    const chapter = event.target.closest("[data-chapter-id]");
    if (chapter) openMaterial(chapter.dataset.chapterId,{book:browse});
    if (event.target.closest("[data-add-book-chapters]")) editBook(browse);
  };
  get("open-book-toc").onclick = () => {
    showPage("library");
    show("toc",activeBook,activeBook === defaultBookId ? material.paper.id : material.id);
    get("collection-title").scrollIntoView({block:"start"});
  };
  get("collection-pages").onclick = (event) => {
    const trigger = event.target.closest("[data-directory-step]");
    if (!trigger || trigger.disabled) return;
    directoryPage += Number(trigger.dataset.directoryStep);
    if (browse === defaultBookId) renderLibrary();
    else renderCollection();
    const target = get(browse === defaultBookId ? "paper-list" : "collection-contents");
    playEffect(target,[{opacity:.65,transform:"perspective(800px) rotateY(3deg)"},
      {opacity:1,transform:"none"}],{duration:220});
  };
  get("book-edit-cancel").onclick = () => edit.close();
  sourceSearch.oninput = () => renderSources();
  get("book-source-add").onclick = () => {
    if (!sources.value || draft.sections.some((row) => row.id === sources.value)) return;
    draft.sections.push({id:sources.value,title:""});
    renderDraft();
  };
  rows.oninput = (event) => {
    const index = event.target.dataset.chapterName;
    if (index !== undefined) draft.sections[index].title = event.target.value;
  };
  rows.onclick = (event) => {
    const remove = event.target.closest("[data-chapter-remove]");
    const move = event.target.closest("[data-chapter-move]");
    if (remove) draft.sections.splice(Number(remove.dataset.chapterRemove),1);
    if (move) {
      const index = Number(move.dataset.rowIndex), to = index + Number(move.dataset.chapterMove);
      const [row] = draft.sections.splice(index,1);
      draft.sections.splice(to,0,row);
    }
    if (remove || move) renderDraft();
  };
  get("edit-book-remove-image").onclick = () => {
    draft.cover = "";
    get("edit-book-image").value = "";
    renderDraft();
  };
  get("edit-book-image").onchange = async (event) => {
    const file = event.target.files[0], active = draft;
    if (!file) return;
    if (!/^image\/(?:png|jpeg|webp)$/.test(file.type) || file.size > 440000) {
      get("book-edit-message").textContent = "请选择小于 440 KB 的 JPEG、PNG 或 WebP 封面图。";
      event.target.value = "";
      return;
    }
    const button = get("book-edit-save");
    button.disabled = true;
    try {
      await new Promise((resolve,reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          if (draft === active && edit.open) {
            draft.cover = String(reader.result);
            get("book-edit-message").textContent = "已选择封面图片。";
            renderDraft();
          }
          resolve();
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
    } catch {
      if (draft === active) get("book-edit-message").textContent = "封面图片读取失败。";
    } finally {
      button.disabled = false;
    }
  };
  get("book-edit-form").onsubmit = (event) => {
    event.preventDefault();
    const title = get("edit-book-name").value.trim();
    if (!title) { get("book-edit-message").textContent = "请填写书名。"; return; }
    const id = draft.id || addBookId();
    const allowed = new Set(draft.sections.map(({id:section}) => section));
    const saved = storeBook(id,(previous) => ({
      ...baseBook,...previous,...draft,title,subtitle:get("edit-book-subtitle").value.trim(),
      color:get("edit-book-color").value,
      last:previous && (id === defaultBookId || allowed.has(previous.last)) ? previous.last : "",
      positions:previous?.positions.filter(([key]) => id === defaultBookId || allowed.has(key)) || [],
    }));
    if (!saved) { get("book-edit-message").textContent = "保存空间不足，可以移除封面图片后重试。"; return; }
    edit.close();
    show("toc",id);
  };

  function planImport(incoming,title,previous) {
    const destination = previous?.id ?? (useBooks ? importInto.value : "");
    if (!destination) return {id:"",title,sections:[]};
    const names = incoming.flatMap((paper) => Object.keys(paper.sections).map((section) => ({
      id:paper.id+":"+section,label:[paper.title,languageLabel(paper.sections[section].language || "en"),
        paper.category || sectionInfo[section].label].join(" · "),
    })));
    const book = state.books.get(destination);
    const sections = [...new Map([...(previous?.sections || []),...names.map(({id})=>({id,title:""}))]
      .map((row)=>[row.id,row])).values()];
    if (new Set([...(book?.sections || []),...sections].map(({id}) => id)).size > 500)
      throw new Error("加上这份资料后会超过一本书的 500 篇上限。");
    if (destination !== "new") return {id:destination,title:previous?.title || (book?.title ?? title),sections};
    get("preview-import-name").value = String(title || "导入资料").slice(0,60);
    get("preview-import-summary").textContent = names.length ? "首份资料共 " + names.length + " 篇" : "首份资料含原卷";
    get("preview-import-list").innerHTML = names.slice(0,40).map(({label}) => '<li>' + esc(label) + '</li>').join("") +
      (names.length > 40 ? '<li>另有 ' + (names.length-40) + ' 篇</li>' : '');
    preview.returnValue = "";
    preview.showModal();
    return new Promise((resolve) => preview.addEventListener("close",() => {
      if (preview.returnValue !== "import") resolve(null);
      else resolve({id:addBookId(),title:get("preview-import-name").value.trim() || "导入资料",sections});
    },{once:true}));
  }

  function completeImport(plan) {
    if (!plan.id || !plan.sections.length) return true;
    const done = storeBook(plan.id,(previous) => {
      const chapters = new Map((previous?.sections || []).map((row) => [row.id,row]));
      for (const row of plan.sections) if (!chapters.has(row.id)) chapters.set(row.id,row);
      return {...baseBook,title:plan.title,subtitle:"",...previous,sections:[...chapters.values()]};
    });
    if (done) show("toc",plan.id);
    return done;
  }

  function restoreBackup(bundle) {
    if (!bundle) return;
    const incoming = decodeBooks(bundle);
    let adopted;
    if (!write((current) => {
      const pristine = current.books.size === 1 && !current.books.get(defaultBookId).last;
      for (const [id,book] of incoming.books) {
        const mine = current.books.get(id);
        if (!mine) { current.books.set(id,book); continue; }
        const newest = book.updatedAt > mine.updatedAt ? book : mine;
        const positions = new Map(mine.positions);
        mergeReadingPositions(positions,book.positions);
        current.books.set(id,{...newest,positions:[...positions]});
      }
      if (pristine) adopted = current.active = incoming.active;
    })) throw new Error("设备无法保存备份里的书架。");
    if (adopted) activeBook = adopted;
    refresh();
  }

  window.addEventListener("storage",(event) => {
    if (event.key !== bookStorage) return;
    state = decodeBooks(readLocal(bookStorage,null));
    refresh();
  });

  return {
    enabled:() => useBooks, active:() => activeBook,
    examToc:() => useBooks && view === "toc" && browse === defaultBookId,
    listingBook:() => useBooks && view === "toc" ? browse : defaultBookId,
    enable(value) { useBooks = value; refresh(); },
    show,refresh,activate,snapshot,restoreBackup,planImport,completeImport,directorySlice,
    resetDirectory() { directoryPage = 0; directoryAnchor = ""; },
    last:() => state.books.get(activeBook)?.last || "",
    contains(id) { return activeBook === defaultBookId || state.books.get(activeBook)?.sections.some((row) => row.id === id); },
    position(id) {
      const book = state.books.get(activeBook);
      return book?.id !== defaultBookId ? book?.positions.find(([key]) => key === id)?.[1] : readingPositions.get(id);
    },
    remember(id,position) {
      const active = activeBook;
      if (active === defaultBookId) return;
      if (!storeBook(active,(book) => {
        const positions = new Map(book?.positions || []);
        mergeReadingPositions(positions,[[id,position]]);
        return {...book,last:id,positions:[...positions]};
      })) flash("设备暂时无法保存书签。");
    },
    neighbor(id,direction) {
      const entries = available(state.books.get(activeBook));
      const index = entries.findIndex((row) => row.id === id);
      return index < 0 ? "" : entries[index+direction]?.id || "";
    },
  };
}
