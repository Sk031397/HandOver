
export function readIssueCache(key){
    try {
        const raw = sessionStorage.getItem(`handover${key}`);
        return raw ? JSON.parse(raw) : null;
    }catch{
        return null;
    }
}

export function writeIssueCache(review){
    const key = review?.issue?.key;
    if(!key) return;
    try {
        sessionStorage.setItem(`handover${key}`, JSON.stringify(review));
    }catch{
        // storage
    }
}

const stores = () => {
    const out = [];
    try { out.push(localStorage);}catch { /* blocked */ }
    try { out.push(sessionStorage);} catch { /* blocked */}
    return out;
}

export function readBylineCache(pageId){
    for(const store of stores()){
        try {
            const raw = store.getItem(`handover${pageId}`);
            if(raw) return JSON.parse(raw);
        }catch { /* try */}
    }
}

export function writeBylineCache(pageId, items) {
  if (!pageId) return;
  for (const store of stores()) {
    try {
      store.setItem(`handover:byline:${pageId}`, JSON.stringify(items));
      return;
    } catch { /* try the next store */ }
  }
}
