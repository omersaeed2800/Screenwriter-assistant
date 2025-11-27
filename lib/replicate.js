import Replicate from 'replicate';
import crypto from 'crypto';

// Initialize Replicate client
export const replicate = new Replicate({
  auth: process.env.REPLICATE_API_TOKEN,
});

// Track last prompt to prevent duplicate API calls (stored in memory - resets on each deployment)
let lastPrompt = null;
let lastPromptHash = null;

// Helper function to generate image description using BLIP
export async function generateImageDescription(imageUrl) {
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

// Build prompt from scene data
export function buildScenePrompt(sceneData) {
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

// Check if prompt is duplicate
export function checkDuplicatePrompt(prompt) {
  const promptHash = crypto.createHash('md5').update(prompt).digest('hex');
  
  if (lastPromptHash === promptHash) {
    return {
      isDuplicate: true,
      lastPrompt: lastPrompt,
      currentPrompt: prompt
    };
  }
  
  // Update tracking
  lastPrompt = prompt;
  lastPromptHash = promptHash;
  
  return {
    isDuplicate: false,
    promptHash: promptHash
  };
}

