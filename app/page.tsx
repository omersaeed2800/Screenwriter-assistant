"use client"

import { useState } from "react"
import { Sidebar } from "@/components/sidebar"
import { SceneEditor } from "@/components/scene-editor"
import { RightPanel } from "@/components/right-panel"

interface Scene {
  id: string
  title: string
  content: string
  contentType: "scene-heading" | "action" | "character" | "dialogue" | "parenthetical" | "transition"
  characters: string[]
  location?: string
  generatedImage?: string
  imageEmbedding?: number[]
  similarLocations?: Array<{
    placeId: string
    name: string
    address: string
    photoUrl: string
    similarity: number
    location: { lat: number; lng: number }
  }>
}

export default function Home() {
  const [scenes, setScenes] = useState<Scene[]>([
    {
      id: "1",
      title: "INT. COFFEE SHOP - DAY",
      content: "The morning sun streams through large windows. A few early customers nurse their drinks.",
      contentType: "action",
      characters: ["Alex", "Jordan"],
      location: "Coffee Shop",
    },
    {
      id: "2",
      title: "ALEX",
      content: "We need to talk about what happened.",
      contentType: "dialogue",
      characters: ["Alex"],
      location: "Coffee Shop",
    },
  ])

  const [activeSceneId, setActiveSceneId] = useState(scenes[0]?.id)
  const [showRightPanel, setShowRightPanel] = useState(false)
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null)

  const activeScene = scenes.find((s) => s.id === activeSceneId)

  const updateScene = (updates: Partial<Scene>) => {
    setScenes(scenes.map((s) => (s.id === activeSceneId ? { ...s, ...updates } : s)))
  }

  const addScene = () => {
    const newScene: Scene = {
      id: Date.now().toString(),
      title: "New Scene",
      content: "",
      contentType: "scene-heading",
      characters: [],
      location: "",
    }
    setScenes([...scenes, newScene])
    setActiveSceneId(newScene.id)
  }

  const deleteScene = (id: string) => {
    const filtered = scenes.filter((s) => s.id !== id)
    setScenes(filtered)
    if (activeSceneId === id && filtered.length > 0) {
      setActiveSceneId(filtered[0].id)
    }
  }

  return (
    <div className="flex h-screen bg-background">
      <Sidebar
        scenes={scenes}
        activeSceneId={activeSceneId}
        onSelectScene={setActiveSceneId}
        onAddScene={addScene}
        onDeleteScene={deleteScene}
      />
      {activeScene && (
        <SceneEditor
          scene={activeScene}
          onUpdate={updateScene}
          onToggleRightPanel={() => setShowRightPanel(!showRightPanel)}
          userLocation={userLocation}
          onLocationChange={setUserLocation}
        />
      )}
      {showRightPanel && <RightPanel scene={activeScene} userLocation={userLocation} onUpdate={updateScene} />}
    </div>
  )
}
