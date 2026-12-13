import { view } from "@forge/bridge";
import { useEffect, useState } from "react"

export default function Byline({error}){
    
    useEffect(() => {
        view.getContext();
    },[]);

    return (
        <div>
        </div>
    )
}