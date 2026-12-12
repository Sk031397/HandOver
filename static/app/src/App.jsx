import React, { useCallback, useEffect, useState} from "react";
import { invoke, view } from "@forge/bridge";
import Byline from "./Byline";
import IssuePanel from "./IssuePanel";

export default function App(){
  const [boot, setBoot] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback((opts = {}) => {
    return invoke('boot')
    .then((data) => {
      setBoot(data);
      setError(null);
      if(data?.review) return;
      if(data?.surface === 'byline') return;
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
        if(data?.review) return;
        if(data?.surface === 'byline') return;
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
      const cached = key;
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

  if(!boot) return null;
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