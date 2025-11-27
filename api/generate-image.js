import { replicate, generateImageDescription, buildScenePrompt, checkDuplicatePrompt } from '../lib/replicate';

export default async function handler(req, res) {
  // Only allow POST requests
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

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
    
    // Check for duplicate prompt
    const duplicateCheck = checkDuplicatePrompt(prompt);
    
    // DIAGNOSTIC: Check if this is the same prompt as last time
    console.log('=== PROMPT CHECK ===');
    console.log('Current prompt:', prompt);
    console.log('Current prompt hash:', duplicateCheck.promptHash);
    console.log('Prompt length:', prompt.length);
    
    if (duplicateCheck.isDuplicate) {
      console.log('⚠️  WARNING: SAME PROMPT AS LAST TIME!');
      console.log('Last prompt was:', duplicateCheck.lastPrompt);
      console.log('This will waste money - prompt has not changed!');
      return res.status(400).json({ 
        error: 'Same prompt as last request. Please modify your scene before generating a new image.',
        isDuplicate: true,
        lastPrompt: duplicateCheck.lastPrompt,
        currentPrompt: prompt
      });
    } else {
      console.log('✅ NEW PROMPT - proceeding with image generation');
      if (duplicateCheck.lastPrompt) {
        console.log('Previous prompt was:', duplicateCheck.lastPrompt);
      }
    }
    console.log('===================');
    
    // DIAGNOSTIC: Log what we're sending to nano-banana
    console.log('=== SENDING TO NANO-BANANA ===');
    console.log('Prompt being sent:', prompt);
    console.log('Prompt hash:', duplicateCheck.promptHash);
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

    return res.status(200).json({
      success: true,
      imageUrl: imageUrl,
      imageDescription: imageDescription,
    });

  } catch (error) {
    console.error('Error generating image:', error);
    return res.status(500).json({
      error: error.message || 'Failed to generate image',
    });
  }
}

