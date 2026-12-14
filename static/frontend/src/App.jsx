import { view } from "@forge/bridge";
import { useEffect, useState } from "react";
import Pipeline from "./Pipeline";

export default function App(){
  const [context,setContext] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    view
    .getContext(setContext)
    .catch(() => setFailed(true));
  },[]);

  return (
    <Pipeline/>
  )
}