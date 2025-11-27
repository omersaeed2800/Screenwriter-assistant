import { generateImageDescription } from '../lib/replicate';

export default async function handler(req, res) {
  // Only allow POST requests
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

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
    console.log(`User location: ${userLocation.lat}, ${userLocation.lng}`);
    console.log(`Search radius: ${radius}m (${radius/1000}km)`);
    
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
    return res.status(200).json({
      success: true,
      matches: placeMatches,
      description: description,
    });

  } catch (error) {
    console.error('Error finding similar locations:', error);
    return res.status(500).json({
      error: error.message || 'Failed to find similar locations',
    });
  }
}

