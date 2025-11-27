import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import Replicate from 'replicate';
import crypto from 'crypto';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

// Initialize Replicate client
const replicate = new Replicate({
  auth: process.env.REPLICATE_API_TOKEN,
});

// Track last prompt to prevent duplicate API calls
let lastPrompt = null;
let lastPromptHash = null;

// Helper function to create embedding from image URL
async function createImageEmbedding(imageUrl) {
  if (!process.env.REPLICATE_API_TOKEN) {
    throw new Error('REPLICATE_API_TOKEN is not configured');
  }

  // Use Replicate clip-features model to get embeddings
  const output = await replicate.run(
    "andreasjansson/clip-features:75b33f253f7714a281ad3e9b28f63e3232d583716ef6718f2e46641077ea040a",
    {
      input: {
        inputs: imageUrl, // Direct image URL
      },
    }
  );

  // Output is an array: [{"input": "url", "embedding": [...]}]
  // Extract the embedding from the first result
  if (Array.isArray(output) && output.length > 0) {
    return output[0].embedding;
  }
  
  throw new Error('Failed to get embedding from Replicate');
}

// Helper function to generate image description using BLIP
async function generateImageDescription(imageUrl) {
  if (!process.env.REPLICATE_API_TOKEN) {
    throw new Error('REPLICATE_API_TOKEN is not configured');
  }

  try {
    console.log('Calling BLIP with image URL:', imageUrl);
    const output = await replicate.run(
      "salesforce/blip:2e1dddc8621f72155f24cf2e0adbde548458d3cab9f00c0139eea840d0ac4746",
      {
        input: {
          image: imageUrl,
        },
      }
    );

    console.log('BLIP raw output:', JSON.stringify(output, null, 2));

    // Handle different output formats
    let description = null;
    
    // Format 1: [{"text":"Caption: ..."}]
    if (Array.isArray(output) && output.length > 0) {
      if (output[0].text) {
        description = output[0].text;
      } else if (typeof output[0] === 'string') {
        description = output[0];
      }
    }
    // Format 2: Direct string
    else if (typeof output === 'string') {
      description = output;
    }
    // Format 3: Object with text property
    else if (output && output.text) {
      description = output.text;
    }

    if (!description) {
      throw new Error(`Unexpected BLIP output format: ${JSON.stringify(output)}`);
    }

    // Remove "Caption: " prefix if present
    if (description.startsWith('Caption: ')) {
      description = description.substring(9);
    }
    
    console.log('BLIP description extracted:', description);
    return description.trim();
  } catch (error) {
    console.error('BLIP API error:', error);
    if (error.message && error.message.includes('429')) {
      throw new Error(`BLIP rate limited. Please wait a moment and try again. ${error.message}`);
    }
    throw new Error(`Failed to get description from BLIP: ${error.message}`);
  }
}

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Helper function to calculate cosine similarity
function cosineSimilarity(vecA, vecB) {
  if (vecA.length !== vecB.length) {
    throw new Error('Vectors must have the same length');
  }

  let dotProduct = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }

  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

// Receive user location
app.post('/api/user-location', (req, res) => {
  try {
    const { location } = req.body;

    if (!location || !location.lat || !location.lng) {
      return res.status(400).json({ error: 'Location with lat and lng is required' });
    }

    console.log('Received user location:', location);
    
    res.json({
      success: true,
      message: 'Location received',
      location: location,
    });
  } catch (error) {
    console.error('Error receiving location:', error);
    res.status(500).json({
      error: error.message || 'Failed to receive location',
    });
  }
});

// Helper function to determine Google Places types from scene data
function getPlaceTypesFromScene(sceneData) {
  const types = [];
  const sceneText = `${sceneData.title || ''} ${sceneData.content || ''} ${sceneData.location || ''}`.toLowerCase();
  
  // Interior places
  if (sceneText.includes('coffee') || sceneText.includes('cafe') || sceneText.includes('coffee shop')) {
    types.push('cafe');
  }
  if (sceneText.includes('restaurant') || sceneText.includes('dining') || sceneText.includes('diner')) {
    types.push('restaurant');
  }
  if (sceneText.includes('bar') || sceneText.includes('pub') || sceneText.includes('nightclub')) {
    types.push('bar');
  }
  if (sceneText.includes('hotel') || sceneText.includes('lobby')) {
    types.push('lodging');
  }
  if (sceneText.includes('office') || sceneText.includes('workspace')) {
    types.push('establishment');
  }
  if (sceneText.includes('store') || sceneText.includes('shop') || sceneText.includes('retail')) {
    types.push('store');
  }
  if (sceneText.includes('library')) {
    types.push('library');
  }
  if (sceneText.includes('museum') || sceneText.includes('gallery')) {
    types.push('museum');
  }
  if (sceneText.includes('theater') || sceneText.includes('cinema') || sceneText.includes('movie')) {
    types.push('movie_theater');
  }
  
  // Exterior places
  if (sceneText.includes('park') || sceneText.includes('garden')) {
    types.push('park');
  }
  if (sceneText.includes('beach') || sceneText.includes('shore')) {
    types.push('beach');
  }
  if (sceneText.includes('street') || sceneText.includes('road') || sceneText.includes('avenue')) {
    types.push('route');
  }
  if (sceneText.includes('bridge')) {
    types.push('bridge');
  }
  if (sceneText.includes('airport')) {
    types.push('airport');
  }
  if (sceneText.includes('station') || sceneText.includes('train')) {
    types.push('transit_station');
  }
  
  // If no specific types found, return common types
  if (types.length === 0) {
    return ['establishment', 'point_of_interest'];
  }
  
  return types;
}

// Find similar locations based on image description (text search)
app.post('/api/find-similar-locations', async (req, res) => {
  try {
    const { imageDescription, imageUrl, userLocation, radius = 5000 } = req.body;

    // Generate description if not provided
    let description = imageDescription;
    if (!description && imageUrl) {
      console.log('Generating image description (on-demand)...');
      try {
        description = await generateImageDescription(imageUrl);
        console.log('Description generated:', description);
      } catch (descError) {
        console.error('Error generating description:', descError);
        return res.status(500).json({ 
          error: 'Failed to generate image description. Please try again.',
          details: descError.message 
        });
      }
    }

    if (!description) {
      return res.status(400).json({ error: 'Image description is required' });
    }

    if (!userLocation || !userLocation.lat || !userLocation.lng) {
      return res.status(400).json({ error: 'User location with lat and lng is required' });
    }

    if (!process.env.GOOGLE_PLACES_API_KEY) {
      return res.status(500).json({ error: 'GOOGLE_PLACES_API_KEY is not configured' });
    }

    const apiKey = process.env.GOOGLE_PLACES_API_KEY;

    // Use NEW Google Places API (Places API New) with the image description
    const textSearchUrl = `https://places.googleapis.com/v1/places:searchText`;
    
    console.log(`Searching for places matching: "${description}"`);
    
    const searchResponse = await fetch(textSearchUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.photos,places.location'
      },
      body: JSON.stringify({
        textQuery: description,
        locationBias: {
          circle: {
            center: {
              latitude: userLocation.lat,
              longitude: userLocation.lng
            },
            radius: radius
          }
        },
        maxResultCount: 10
      })
    });

    if (!searchResponse.ok) {
      const errorText = await searchResponse.text();
      console.error('Places API error response:', errorText);
      throw new Error(`Google Places API error: ${searchResponse.status} - ${errorText}`);
    }

    const searchData = await searchResponse.json();
    const places = searchData.places || [];
    console.log(`Found ${places.length} places matching the description`);

    // Get top 3 places with photos
    const placeMatches = [];
    
    for (const place of places.slice(0, 10)) { // Check up to 10 to find 3 with photos
      if (placeMatches.length >= 3) break;
      
      try {
        // New API includes photos in the response, but we need to get photo URL
        if (!place.photos || place.photos.length === 0) {
          continue; // Skip places without photos
        }

        // Get the first photo - new API uses different photo reference format
        const photo = place.photos[0];
        // New API photo URL format
        const photoUrl = `https://places.googleapis.com/v1/${photo.name}/media?maxHeightPx=400&maxWidthPx=400&key=${apiKey}`;

        placeMatches.push({
          placeId: place.id,
          name: place.displayName?.text || 'Unknown',
          address: place.formattedAddress || 'Address not available',
          photoUrl: photoUrl,
          location: {
            lat: place.location?.latitude || 0,
            lng: place.location?.longitude || 0,
          },
        });
      } catch (error) {
        console.error(`Error processing place ${place.id}:`, error);
        continue;
      }
    }

    console.log(`Returning ${placeMatches.length} matching places`);
    res.json({
      success: true,
      matches: placeMatches,
      description: description,
    });

  } catch (error) {
    console.error('Error finding similar locations:', error);
    res.status(500).json({
      error: error.message || 'Failed to find similar locations',
    });
  }
});

// Convert image to vector embedding using Hugging Face CLIP
app.post('/api/create-embedding', async (req, res) => {
  try {
    const { imageUrl } = req.body;

    if (!imageUrl) {
      return res.status(400).json({ error: 'Image URL is required' });
    }

    if (!process.env.HUGGINGFACE_API_KEY) {
      return res.status(500).json({ error: 'HUGGINGFACE_API_KEY is not configured' });
    }

    // Use the helper function to create embedding
    const embedding = await createImageEmbedding(imageUrl);

    res.json({
      success: true,
      embedding: embedding,
    });

  } catch (error) {
    console.error('Error creating embedding:', error);
    res.status(500).json({
      error: error.message || 'Failed to create embedding',
    });
  }
});

// Generate image from scene using Replicate
app.post('/api/generate-image', async (req, res) => {
  try {
    const { sceneData } = req.body;

    // DIAGNOSTIC: Log what we receive from frontend
    console.log('=== BACKEND: Received request ===');
    console.log('Full sceneData received:', JSON.stringify(sceneData, null, 2));
    console.log('sceneData.content:', sceneData?.content);
    console.log('sceneData.content length:', sceneData?.content?.length || 0);
    console.log('sceneData.title:', sceneData?.title);
    console.log('sceneData.location:', sceneData?.location);
    console.log('================================');

    if (!sceneData) {
      return res.status(400).json({ error: 'Scene data is required' });
    }

    if (!process.env.REPLICATE_API_TOKEN) {
      return res.status(500).json({ error: 'REPLICATE_API_TOKEN is not configured' });
    }

    // Build prompt from scene
    const prompt = buildScenePrompt(sceneData);
    
    // Create a hash of the prompt for comparison
    const promptHash = crypto.createHash('md5').update(prompt).digest('hex');
    
    // DIAGNOSTIC: Check if this is the same prompt as last time
    console.log('=== PROMPT CHECK ===');
    console.log('Current prompt:', prompt);
    console.log('Current prompt hash:', promptHash);
    console.log('Prompt length:', prompt.length);
    
    if (lastPromptHash === promptHash) {
      console.log('⚠️  WARNING: SAME PROMPT AS LAST TIME!');
      console.log('Last prompt was:', lastPrompt);
      console.log('This will waste money - prompt has not changed!');
      return res.status(400).json({ 
        error: 'Same prompt as last request. Please modify your scene before generating a new image.',
        isDuplicate: true,
        lastPrompt: lastPrompt,
        currentPrompt: prompt
      });
    } else {
      console.log('✅ NEW PROMPT - proceeding with image generation');
      if (lastPrompt) {
        console.log('Previous prompt was:', lastPrompt);
        console.log('Previous prompt hash:', lastPromptHash);
      }
    }
    console.log('===================');
    
    // Update last prompt tracking
    lastPrompt = prompt;
    lastPromptHash = promptHash;
    
    // DIAGNOSTIC: Log what we're sending to nano-banana
    console.log('=== SENDING TO NANO-BANANA ===');
    console.log('Prompt being sent:', prompt);
    console.log('Prompt hash:', promptHash);
    const randomSeed = Math.floor(Math.random() * 2147483647);
    console.log('Random seed:', randomSeed);
    console.log('=============================');
    
    // Use Replicate client to run nano-banana
    const output = await replicate.run("google/nano-banana", {
      input: {
        prompt: prompt,
        seed: randomSeed, // Add seed for variety
      },
    });

    // Get the image URL
    // The output might be a URL string, array, or object with url() method
    let imageUrl;
    if (typeof output === 'string') {
      imageUrl = output;
    } else if (Array.isArray(output)) {
      imageUrl = output[0];
    } else if (output && typeof output.url === 'function') {
      imageUrl = output.url();
    } else if (output && output.url) {
      imageUrl = output.url;
    } else {
      imageUrl = output;
    }

    // Generate comprehensive description of the image using BLIP
    let imageDescription = null;
    try {
      console.log('Generating image description using BLIP...');
      imageDescription = await generateImageDescription(imageUrl);
      console.log('✅ Image description generated successfully:', imageDescription);
    } catch (descError) {
      console.error('❌ Error generating image description:', descError);
      console.error('Error details:', descError.message);
      // Non-fatal - continue without description, but log it clearly
      console.log('⚠️  Continuing without image description - location search may not work until description is generated');
    }

    res.json({
      success: true,
      imageUrl: imageUrl,
      imageDescription: imageDescription,
    });

  } catch (error) {
    console.error('Error generating image:', error);
    res.status(500).json({
      error: error.message || 'Failed to generate image',
    });
  }
});

function buildScenePrompt(sceneData) {
  // Just use the scene content directly - it's already a complete description
  let prompt = sceneData.content || '';
  
  // Only add minimal quality tags for realism
  if (prompt) {
    prompt += ', photorealistic, ultra realistic, 8k, professional photography, real world location, documentary style, photograph';
  }
  
  console.log('=== SIMPLIFIED PROMPT ===');
  console.log('Scene content:', sceneData.content);
  console.log('Final prompt:', prompt);
  console.log('Prompt length:', prompt.length);
  console.log('========================');
  
  return prompt;
}

app.listen(PORT, () => {
  console.log(`Backend server running on http://localhost:${PORT}`);
});
