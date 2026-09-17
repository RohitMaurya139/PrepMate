const STYLES = {
    purple: "bg-purple-50 text-purple-700 border-purple-200",
    red: "bg-red-50 text-red-700 border-red-200",
    green: "bg-green-50 text-green-700 border-green-200",
    yellow: "bg-yellow-50 text-yellow-700 border-yellow-200",
};

/** A small labelled chip for skills, keywords and recommendations. */
function Tag({ text, color = "purple" }) {
    return (
        <span className={`inline-block text-[10px] px-1.5 py-1 rounded-md border font-medium ${STYLES[color] ?? STYLES.purple}`}>
            {text}
        </span>
    )
}

export default Tag
