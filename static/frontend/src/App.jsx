import React, { useCallback, useEffect, useState} from "react";
import { invoke, view } from "@forge/bridge";
import Byline from "./Byline";
import IssuePanel from "./IssuePanel";
import { readIssueCache, writeIssueCache, readBylineCache, writeBylineCache } from './cache.js';

function cacheByline(data) {
  if (data.pageId) writeBylineCache(data.pageId, data.issues || []);
}
function Skeleton(){
  return (
    <div></div>
  )
}

export default function App(){
  const [boot, setBoot] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback((opts = {}) => {
    return invoke('boot')
    .then((data) => {
      setBoot(data);
      setError(null);
      if(data?.review) writeIssueCache(data.review);
      if(data?.surface === 'byline') cacheByline(data);
      return data;
    })
    .catch((e) => {
      if(!opts.keep) setError(e.message || String(e));
      throw e;
    })
  },[]);
  useEffect(() => {
    let cancelled = false;
    invoke('boot')
      .then((data) => {
        if(cancelled) return;
        setBoot(data);
        setError(null);
        if(data?.review) writeBylineCache(data.review);
        if(data?.surface === 'byline') cacheByline(data);
      })
      .catch((e) => {
        if(!cancelled) setError(e.message || String(e));
      });
      return () => {
        cancelled = true;
      }
  },[]);

  useEffect(() => {
    let cancelled = false;
    view.getContext().then((ctx) => {
      if(cancelled || boot) return;
      const key = ctx.extension?.issue?.key;
      const pageId = ctx.extension?.content?.id;
      const cached = key ? readIssueCache(key) : null;
      if(cached) setBoot({ surface:'issue', review: cached, fromCache: true, siteUrl: ctx.siteUrl || null });
      const cachedItems = pageId ? readBylineCache(String(pageId)) : null;
      if(cachedItems) setBoot({ surface:'byline', issues: cachedItems, siteUrl:ctx.siteUrl || null, fromCache: true });
    }).catch(() => {});
    return () => {
      cancelled = true;
    }
  },[boot]);

  if(error && !boot){
    return (
      <div>
        <p> cannot be load</p>
      </div>
    );
  }

  if(!boot) return <Skeleton/>;
  if(boot.surface === 'byline'){
    return <Byline error={error}/>;
  }
  return (
    <IssuePanel
    initial={boot.review}
    onRefresh={async () => {
      const data = await load({ keep: true });
      return data?.review;
    }}
    />
  )
}