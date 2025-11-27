"use client"

import { MapPin, ImageIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"

interface Scene {
  id: string
  title: string
  location?: string
  generatedImage?: string
  similarLocations?: Array<{
    placeId: string
    name: string
    address: string
    photoUrl: string
    similarity?: number
    location: { lat: number; lng: number }
  }>
}

interface RightPanelProps {
  scene: Scene
  userLocation?: { lat: number; lng: number } | null
  onUpdate?: (updates: Partial<Scene>) => void
}

export function RightPanel({ scene, userLocation, onUpdate }: RightPanelProps) {
  return (
    <div className="w-96 border-l border-border bg-card flex flex-col h-screen overflow-hidden">
      <div className="p-6 border-b border-border flex-shrink-0">
        <h2 className="text-lg font-semibold text-foreground">Assets</h2>
        <p className="text-sm text-muted-foreground">Images and locations for {scene.title}</p>
      </div>

      <ScrollArea className="flex-1 min-h-0 overflow-auto">
        <div className="p-6 space-y-6">
          {scene.generatedImage && (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-accent" />
                Generated Storyboard
              </h3>
              <div className="rounded-lg overflow-hidden bg-muted/50 border border-border">
                <img
                  src={scene.generatedImage || "/placeholder.svg"}
                  alt="Generated scene visualization"
                  className="w-full h-auto"
                />
              </div>
            </div>
          )}

          {scene.similarLocations && scene.similarLocations.length > 0 && (
            <div className="space-y-4">
              <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <MapPin className="w-4 h-4 text-accent" />
                Similar Locations ({scene.similarLocations.length})
              </h3>
              {scene.similarLocations.map((place, index) => (
                <div 
                  key={place.placeId} 
                  className="space-y-2 rounded-lg overflow-hidden bg-muted/50 border border-border cursor-pointer hover:bg-muted hover:border-accent transition-colors"
                  onClick={() => {
                    if (onUpdate) {
                      onUpdate({ location: `${place.name}, ${place.address}` });
                    }
                  }}
                >
                  <div className="relative">
                    <img
                      src={place.photoUrl}
                      alt={place.name}
                      className="w-full h-32 object-cover"
                    />
                    <div className="absolute top-2 right-2 bg-background/90 px-2 py-1 rounded text-xs font-semibold">
                      #{index + 1}
                    </div>
                  </div>
                  <div className="p-3 space-y-1">
                    <p className="text-sm font-semibold text-foreground">{place.name}</p>
                    <p className="text-xs text-muted-foreground">{place.address}</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {scene.location && !scene.similarLocations && (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <MapPin className="w-4 h-4 text-accent" />
                Location Scout
              </h3>
              <div className="rounded-lg overflow-hidden bg-muted/50 border border-border p-4">
                <p className="text-sm text-foreground font-medium">{scene.location}</p>
              </div>
            </div>
          )}

          {!scene.generatedImage && !scene.location && !scene.similarLocations && (
            <div className="flex items-center justify-center h-48 text-muted-foreground">
              <p className="text-sm text-center">Generate an image or add a location to see assets here</p>
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  )
}
