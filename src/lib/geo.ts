export type MapRegion = 'india' | 'tamil-nadu';

export const MAP_PRESETS: Record<
  MapRegion,
  { center: [number, number]; zoom: number; bounds: [[number, number], [number, number]] }
> = {
  india: {
    center: [22.9734, 78.9629],
    zoom: 5,
    bounds: [[6.5, 68], [37.5, 97.5]],
  },
  'tamil-nadu': {
    center: [11.1271, 78.6569],
    zoom: 8,
    bounds: [[8, 76.2], [13.6, 80.4]],
  },
};

export const INDIAN_STATES = [
  'Andaman and Nicobar Islands',
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chandigarh',
  'Chhattisgarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jammu and Kashmir',
  'Jharkhand',
  'Kerala',
  'Ladakh',
  'Lakshadweep',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Puducherry',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttarakhand',
  'Uttar Pradesh',
  'West Bengal',
  'Karnataka',
  'Madhya Pradesh',
] as const;

export const TAMIL_NADU_DISTRICTS = [
  'Ariyalur',
  'Chengalpattu',
  'Chennai',
  'Coimbatore',
  'Cuddalore',
  'Dharmapuri',
  'Dindigul',
  'Erode',
  'Kallakurichi',
  'Kanniyakumari',
  'Karur',
  'Madurai',
  'The Nilgiris',
  'Namakkal',
  'Perambalur',
  'Ramanathapuram',
  'Ranipet',
  'Salem',
  'Sivaganga',
  'Theni',
  'Tenkasi',
  'Thiruvarur',
  'Tiruchirappalli',
  'Tirunelveli',
  'Tiruppur',
  'Tirupathur',
  'Thiruvallur',
  'Tiruvannamalai',
  'Tuticorin',
  'Vellore',
  'Villupuram',
  'Virudhunagar',
  'Krishnagiri',
  'Nagapattinam',
  'Mayiladuthurai',
  'Kanchipuram',
  'Thanjavur',
  'Pudukkottai',
] as const;

export const DISTRICT_ALIASES: Record<string, readonly string[]> = {
  Chennai: ['Chennai', 'Madras'],
  Kanniyakumari: ['Kanniyakumari', 'Kanyakumari'],
  'The Nilgiris': ['The Nilgiris', 'Nilgiris'],
  Tiruchirappalli: ['Tiruchirappalli', 'Trichy'],
  Tuticorin: ['Tuticorin', 'Thoothukudi'],
  Villupuram: ['Villupuram', 'Viluppuram'],
  Tirupathur: ['Tirupathur', 'Tirupattur'],
  Kanchipuram: ['Kanchipuram', 'Kancheepuram'],
  Thanjavur: ['Thanjavur', 'Tanjore'],
};

export const STATE_ALIASES: Record<string, readonly string[]> = {
  'Tamil Nadu': ['Tamil Nadu', 'Tamilnadu', 'TN'],
};

export function normalizePlace(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function placeMatches(value: string, selected: string, aliases: readonly string[] = []) {
  const normalizedValue = normalizePlace(value);
  return [selected, ...aliases].some((candidate) => normalizePlace(candidate) === normalizedValue);
}
