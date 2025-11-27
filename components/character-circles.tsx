"use client"

import { X, Plus } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { useState } from "react"

interface CharacterCirclesProps {
  characters: string[]
  onChange: (characters: string[]) => void
}

export function CharacterCircles({ characters, onChange }: CharacterCirclesProps) {
  const [newCharacter, setNewCharacter] = useState("")

  const addCharacter = () => {
    if (newCharacter.trim()) {
      onChange([...characters, newCharacter])
      setNewCharacter("")
    }
  }

  const removeCharacter = (index: number) => {
    onChange(characters.filter((_, i) => i !== index))
  }

  return (
    <div className="space-y-3">
      <label className="text-sm font-medium text-foreground">Characters</label>
      <div className="flex flex-wrap gap-2">
        {characters.map((char, index) => (
          <div
            key={index}
            className="group flex items-center gap-2 bg-accent/10 border border-accent rounded-full px-3 py-1 hover:bg-accent/20 transition-colors"
          >
            <div className="w-6 h-6 rounded-full bg-primary flex items-center justify-center text-xs font-bold text-primary-foreground">
              {char.charAt(0).toUpperCase()}
            </div>
            <span className="text-sm">{char}</span>
            <button
              onClick={() => removeCharacter(index)}
              className="opacity-0 group-hover:opacity-100 transition-opacity ml-1"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        ))}
      </div>

      <div className="flex gap-2">
        <Input
          value={newCharacter}
          onChange={(e) => setNewCharacter(e.target.value)}
          onKeyPress={(e) => e.key === "Enter" && addCharacter()}
          placeholder="Add character name"
          className="bg-muted"
        />
        <Button onClick={addCharacter} size="sm" className="gap-1 bg-primary hover:bg-primary/90">
          <Plus className="w-4 h-4" />
        </Button>
      </div>
    </div>
  )
}
