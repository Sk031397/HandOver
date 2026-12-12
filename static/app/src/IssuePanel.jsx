import { useState } from "react"

export default function IssuePanel({ initial, onRefresh }) {
    const [data, setData] = useState(initial || null);
    const [error, setError] = useState(null);
    return (
        <div>

        </div>
    )
}