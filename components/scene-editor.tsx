"use client"

import { useState, useRef, useEffect } from "react"
import { ImageIcon, MapPin, Wand2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { CharacterCircles } from "./character-circles"

interface Scene {
  id: string
  title: string
  content: string
  contentType: "scene-heading" | "action" | "character" | "dialogue" | "parenthetical" | "transition"
  characters: string[]
  location?: string
  generatedImage?: string
  imageDescription?: string
  similarLocations?: Array<{
    placeId: string
    name: string
    address: string
    photoUrl: string
    similarity: number
    location: { lat: number; lng: number }
  }>
}

interface SceneEditorProps {
  scene: Scene
  onUpdate: (updates: Partial<Scene>) => void
  onToggleRightPanel: () => void
  userLocation: { lat: number; lng: number } | null
  onLocationChange: (location: { lat: number; lng: number } | null) => void
}

export function SceneEditor({ scene, onUpdate, onToggleRightPanel, userLocation, onLocationChange }: SceneEditorProps) {
  const [isGenerating, setIsGenerating] = useState(false)
  const [isGettingLocation, setIsGettingLocation] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const prevSceneIdRef = useRef<string>(scene.id)
  const prevContentTypeRef = useRef<string>(scene.contentType)

  // Auto-focus when scene changes or content type changes
  useEffect(() => {
    const shouldFocus = scene.id !== prevSceneIdRef.current || scene.contentType !== prevContentTypeRef.current
    if (shouldFocus) {
      // Small delay to ensure DOM is updated
      const timer = setTimeout(() => {
        textareaRef.current?.focus()
      }, 100)
      prevSceneIdRef.current = scene.id
      prevContentTypeRef.current = scene.contentType
      return () => clearTimeout(timer)
    }
  }, [scene.id, scene.contentType])

  // Callback ref to set focus when textarea mounts
  const setTextareaRef = (element: HTMLTextAreaElement | null) => {
    textareaRef.current = element
    // Auto-focus on mount if this is a new scene or content type change
    if (element) {
      const shouldFocus = scene.id !== prevSceneIdRef.current || scene.contentType !== prevContentTypeRef.current
      if (shouldFocus) {
        setTimeout(() => element.focus(), 50)
      }
    }
  }

  const handleGenerateImage = async () => {
    setIsGenerating(true);
    
    try {
      // DIAGNOSTIC: Log what we're reading from state
      console.log('=== FRONTEND: Reading scene state ===');
      console.log('scene.content:', scene.content);
      console.log('scene.title:', scene.title);
      console.log('scene.location:', scene.location);
      console.log('scene.contentType:', scene.contentType);
      console.log('scene.characters:', scene.characters);
      console.log('Full scene object:', JSON.stringify(scene, null, 2));
      
      const sceneData = {
        title: scene.title,
        content: scene.content,
        contentType: scene.contentType,
        characters: scene.characters,
        location: scene.location,
      };
      
      console.log('=== FRONTEND: Sending to backend ===');
      console.log('sceneData being sent:', JSON.stringify(sceneData, null, 2));
      console.log('sceneData.content length:', sceneData.content?.length || 0);
      console.log('===================================');
      
      const response = await fetch("http://localhost:3001/api/generate-image", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ sceneData }),
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to generate image");
      }
      
      const data = await response.json();
      
      // Update scene with generated image and description
      onUpdate({
        generatedImage: data.imageUrl,
        imageDescription: data.imageDescription,
      });
      
      onToggleRightPanel();
    } catch (error: any) {
      console.error("Error generating image:", error);
      alert(`Failed to generate image: ${error.message}`);
    } finally {
      setIsGenerating(false);
    }
  }

  const handleGetLocation = () => {
    setIsGettingLocation(true);
    
    if (!navigator.geolocation) {
      alert("Geolocation is not supported by your browser");
      setIsGettingLocation(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const location = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        };
        onLocationChange(location);
        
        // If we have a generated image, search for similar locations
        if (scene.generatedImage) {
          try {
            const response = await fetch("http://localhost:3001/api/find-similar-locations", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                imageDescription: scene.imageDescription,
                imageUrl: scene.generatedImage,
                userLocation: location,
                sceneData: {
                  title: scene.title,
                  content: scene.content,
                  location: scene.location,
                  characters: scene.characters,
                },
                radius: 5000, // 5km
              }),
            });
            
            if (!response.ok) {
              const errorData = await response.json();
              throw new Error(errorData.error || "Failed to find similar locations");
            }
            
            const data = await response.json();
            
            // Update scene with similar locations
            onUpdate({
              similarLocations: data.matches,
            });
            
            console.log(`Found ${data.matches.length} similar locations`);
          } catch (error: any) {
            console.error("Error finding similar locations:", error);
            alert(`Failed to find similar locations: ${error.message}`);
          }
        } else {
          // Just send location to backend if no embedding yet
          try {
            const response = await fetch("http://localhost:3001/api/user-location", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
              },
              body: JSON.stringify({ location }),
            });
            
            if (!response.ok) {
              const errorData = await response.json();
              console.error("Failed to send location to backend:", errorData);
            }
          } catch (error) {
            console.error("Error sending location to backend:", error);
          }
        }
        
        setIsGettingLocation(false);
        onToggleRightPanel();
        alert(`Location found: ${location.lat.toFixed(4)}, ${location.lng.toFixed(4)}`);
      },
      (error) => {
        console.error("Error getting location:", error);
        alert(`Failed to get location: ${error.message}`);
        setIsGettingLocation(false);
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      }
    );
  }

  const getPlaceholderText = () => {
    const placeholders: Record<typeof scene.contentType, string> = {
      "scene-heading": "INT. LOCATION - TIME OF DAY",
      action: "Write action and scene description here...",
      character: "CHARACTER NAME",
      dialogue: "Write dialogue here...",
      parenthetical: "(action while speaking)",
      transition: "CUT TO:",
    }
    return placeholders[scene.contentType]
  }

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="border-b border-border bg-card p-6">
        <div className="space-y-4">
          <div className="flex gap-4 items-end">
            <Select value={scene.contentType} onValueChange={(value: any) => onUpdate({ contentType: value })}>
              <SelectTrigger className="w-48 bg-muted">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="scene-heading">Scene Heading</SelectItem>
                <SelectItem value="action">Action</SelectItem>
                <SelectItem value="character">Character</SelectItem>
                <SelectItem value="dialogue">Dialogue</SelectItem>
                <SelectItem value="parenthetical">Parenthetical</SelectItem>
                <SelectItem value="transition">Transition</SelectItem>
              </SelectContent>
            </Select>

            <Input
              value={scene.location || ""}
              onChange={(e) => onUpdate({ location: e.target.value })}
              placeholder="Location"
              className="flex-1 bg-muted"
            />
          </div>

          <CharacterCircles characters={scene.characters} onChange={(characters) => onUpdate({ characters })} />
        </div>
      </div>

      <div
        className="flex-1 overflow-auto p-8 bg-card text-foreground"
        style={{ fontFamily: '"Courier Prime", "Courier New", monospace' }}
      >
        <div className="max-w-2xl mx-auto space-y-2" style={{ fontSize: "12px", lineHeight: "1.5" }}>
          {scene.contentType === "scene-heading" && (
            <div className="font-bold tracking-wide">
              <Textarea
                ref={setTextareaRef}
                value={scene.title}
                onChange={(e) => onUpdate({ title: e.target.value })}
                placeholder="INT. LOCATION - TIME OF DAY"
                className="bg-card text-foreground border-0 resize-none p-0 focus-visible:ring-0 font-bold tracking-wide"
                style={{ fontFamily: '"Courier Prime", "Courier New", monospace', fontSize: "12px" }}
              />
            </div>
          )}

          {scene.contentType === "action" && (
            <Textarea
              ref={setTextareaRef}
              value={scene.content}
              onChange={(e) => onUpdate({ content: e.target.value })}
              placeholder={getPlaceholderText()}
              className="bg-card text-foreground border-0 resize-none p-0 focus-visible:ring-0 h-full min-h-96"
              style={{ fontFamily: '"Courier Prime", "Courier New", monospace', fontSize: "12px" }}
            />
          )}

          {scene.contentType === "character" && (
            <div className="pt-6" style={{ marginLeft: "3.7in" }}>
              <Textarea
                ref={setTextareaRef}
                value={scene.title}
                onChange={(e) => onUpdate({ title: e.target.value })}
                placeholder="CHARACTER NAME"
                className="bg-card text-foreground border-0 resize-none p-0 focus-visible:ring-0 font-bold"
                style={{ fontFamily: '"Courier Prime", "Courier New", monospace', fontSize: "12px" }}
              />
            </div>
          )}

          {scene.contentType === "dialogue" && (
            <div style={{ marginLeft: "1.5in", marginRight: "1.5in" }}>
              <Textarea
                ref={setTextareaRef}
                value={scene.content}
                onChange={(e) => onUpdate({ content: e.target.value })}
                placeholder="Write dialogue here..."
                className="bg-card text-foreground border-0 resize-none p-0 focus-visible:ring-0 h-full min-h-96"
                style={{
                  fontFamily: '"Courier Prime", "Courier New", monospace',
                  fontSize: "12px",
                  wordWrap: "break-word",
                  whiteSpace: "pre-wrap",
                }}
              />
            </div>
          )}

          {scene.contentType === "parenthetical" && (
            <div style={{ marginLeft: "2.2in" }}>
              <Textarea
                ref={setTextareaRef}
                value={scene.content}
                onChange={(e) => onUpdate({ content: e.target.value })}
                placeholder="(action while speaking)"
                className="bg-card text-foreground border-0 resize-none p-0 focus-visible:ring-0"
                style={{ fontFamily: '"Courier Prime", "Courier New", monospace', fontSize: "12px" }}
              />
            </div>
          )}

          {scene.contentType === "transition" && (
            <div className="font-bold text-right pr-1">
              <Textarea
                ref={setTextareaRef}
                value={scene.content}
                onChange={(e) => onUpdate({ content: e.target.value })}
                placeholder="CUT TO:"
                className="bg-card text-foreground border-0 resize-none p-0 focus-visible:ring-0 font-bold text-right"
                style={{ fontFamily: '"Courier Prime", "Courier New", monospace', fontSize: "12px" }}
              />
            </div>
          )}
        </div>
      </div>

      <div className="border-t border-border bg-card p-6 flex gap-3">
        <Button onClick={handleGenerateImage} disabled={isGenerating} className="gap-2 bg-primary hover:bg-primary/90">
          <Wand2 className="w-4 h-4" />
          {isGenerating ? "Generating..." : "Visualize Image"}
        </Button>

        <Button 
          variant="outline" 
          className="gap-2 bg-transparent" 
          onClick={handleGetLocation}
          disabled={isGettingLocation}
        >
          <MapPin className="w-4 h-4" />
          {isGettingLocation ? "Getting Location..." : "Find Location"}
        </Button>

        <Button variant="outline" className="gap-2 bg-transparent">
          <ImageIcon className="w-4 h-4" />
          View Storyboard
        </Button>
      </div>
    </div>
  )
}
