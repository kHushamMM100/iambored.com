export interface Recommendation {
  title: string;
  location: string;
  description: string;
  timeAppropriate: string;
  category: string;
  stepsData?: {
    steps: string[];
    troubleshootingQueries?: { issue: string; answer: string }[];
  };
}

export interface RecommendationResponse {
  recommendations: Recommendation[];
  weather: string;
  time: string;
}

export type Vibe = 'Chill' | 'Adrenaline' | 'Party' | 'Weird/Random' | 'Foodie';
export type Companions = 'Solo' | 'Friends' | 'Date' | 'Family';

export interface HiddenGem {
  id: string;
  location: string;
  description: string;
  activities: string;
  approved: boolean;
}
