"use client"

interface ScreenplayFormatterProps {
  contentType: "scene-heading" | "action" | "character" | "dialogue" | "parenthetical" | "transition"
  title?: string
  content: string
}

export function ScreenplayFormatter({ contentType, title, content }: ScreenplayFormatterProps) {
  const getMargins = () => {
    switch (contentType) {
      case "scene-heading":
        return { left: "1in", right: "1in" }
      case "action":
        return { left: "1in", right: "1in" }
      case "character":
        return { left: "3.7in", right: "1in" }
      case "dialogue":
        return { left: "1.5in", right: "1.5in" }
      case "parenthetical":
        return { left: "2.2in", right: "1.5in" }
      case "transition":
        return { left: "1in", right: "1in", textAlign: "right" as const }
      default:
        return { left: "1in", right: "1in" }
    }
  }

  const margins = getMargins()

  const getStyles = () => {
    const baseStyle = {
      fontFamily: '"Courier Prime", "Courier New", monospace',
      fontSize: "12px",
      lineHeight: "1.5",
      marginLeft: margins.left,
      marginRight: margins.right,
    }

    switch (contentType) {
      case "scene-heading":
        return { ...baseStyle, fontWeight: "bold", letterSpacing: "0.05em" }
      case "character":
        return { ...baseStyle, fontWeight: "bold" }
      case "transition":
        return { ...baseStyle, fontWeight: "bold", textAlign: margins.textAlign }
      default:
        return baseStyle
    }
  }

  return (
    <div style={getStyles()} className="screenplay-element">
      {title && <div className="font-bold">{title}</div>}
      <div className="whitespace-pre-wrap">{content}</div>
    </div>
  )
}
