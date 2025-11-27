"use client"

import { Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"

interface Scene {
  id: string
  title: string
  contentType: "dialogue" | "scene-description" | "action" | "transition"
}

interface SidebarProps {
  scenes: Scene[]
  activeSceneId: string
  onSelectScene: (id: string) => void
  onAddScene: () => void
  onDeleteScene: (id: string) => void
}

export function Sidebar({ scenes, activeSceneId, onSelectScene, onAddScene, onDeleteScene }: SidebarProps) {
  return (
    <div className="w-80 border-r border-border bg-card flex flex-col">
      <div className="p-6 border-b border-border">
        <h1 className="text-2xl font-bold text-foreground mb-2">Screenplay</h1>
        <p className="text-sm text-muted-foreground">Manage your scenes</p>
      </div>

      <ScrollArea className="flex-1">
        <div className="p-4 space-y-2">
          {scenes.map((scene) => (
            <div
              key={scene.id}
              className={`group relative p-3 rounded-lg cursor-pointer transition-all duration-200 ${
                activeSceneId === scene.id
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted/50 text-foreground hover:bg-muted"
              }`}
              onClick={() => onSelectScene(scene.id)}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <h3 className="font-semibold text-sm truncate">{scene.title}</h3>
                  <p className="text-xs opacity-75">{scene.contentType.replace("-", " ")}</p>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    onDeleteScene(scene.id)
                  }}
                  className="opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </ScrollArea>

      <div className="p-4 border-t border-border">
        <Button onClick={onAddScene} className="w-full gap-2 bg-primary hover:bg-primary/90">
          <Plus className="w-4 h-4" />
          New Scene
        </Button>
      </div>
    </div>
  )
}
