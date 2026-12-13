import { useCallback, useEffect, useState } from "react"
import { writeIssueCache } from "./cache";
import { call } from './api';
import { events, rovo } from "@forge/bridge";
export default function IssuePanel({ initial, onRefresh }) {
    const [data, setData] = useState(initial || null);
    const [error, setError] = useState(null);
    const [rovoOn,setRovoOn] = useState(false);
    const [busy,setBusy] = useState(false);

    const apply = useCallback((d) => {
        setData(d);
        setError(null);
        if(d) writeIssueCache(d);
    },[]);

 const load = useCallback(() => {
   const refresh = onRefresh
     ? onRefresh().then((d) => d || call(''))
     : call('');
   return refresh.then(apply).catch((e) => setError(e.message || String(e)));
 }, [onRefresh, apply]);

 useEffect(() => {
    if(!initial) load();
    rovo.isEnabled().then(setRovoOn).catch(() => setRovoOn(false));
    const sub = events.on('JIRA_ISSUE_CHANGED',load);
    return () => { sub.then((s) => s.unsubscribe()).catch(() => {});};
 },[initial,load]);

 const act = async (name,payload) => {
    setBusy(true);
    try { await call(name,payload); await load(); }
    catch(e) { setError(e.message || String(e));}
    finally{ setBusy(false);}
 }
   if (error && !data) return <div className="sp-root"><p className="sp-error">HandOver could not load: {error}</p></div>;
   if(!data)return (
    <div></div>
   )
    return (
        <div>
            <div>
                <header></header>
                {error && <p className="sp-error">{error}</p>}

                <section>
                    <h2></h2>
                </section>
            </div>
        </div>
    )
}