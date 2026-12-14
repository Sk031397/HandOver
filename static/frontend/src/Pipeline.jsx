

export default function Pipeline(){
    return (
        <main className="flex flex-col gap-4">
            <label className="flex flex-col gap-1">
                <textarea
                rows={10}
                onChange={() => {}}
                className="rounded border"
                />
            </label>

            <button className="bg-blue-700 text-white">
                Action Plan
            </button>
        </main>
    )
}