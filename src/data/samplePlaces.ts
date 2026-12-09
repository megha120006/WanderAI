import type {
  CategoryTag,
  CuratedPlace,
  CuratedPlaceRecord,
  InterestCategory,
} from '../types.ts';

export interface DestinationCatalogGroup {
  region: 'East India' | 'North India' | 'West and Central India' | 'South India';
  destinations: Array<{ destination: string; state: string }>;
}

export const DESTINATION_CATALOG: DestinationCatalogGroup[] = [
  {
    region: 'East India',
    destinations: [
      { destination: 'Kolkata', state: 'West Bengal' },
      { destination: 'Jamshedpur', state: 'Jharkhand' },
      { destination: 'Darjeeling', state: 'West Bengal' },
      { destination: 'Gangtok', state: 'Sikkim' },
      { destination: 'Bhubaneswar', state: 'Odisha' },
      { destination: 'Puri', state: 'Odisha' },
    ],
  },
  {
    region: 'North India',
    destinations: [
      { destination: 'Jaipur', state: 'Rajasthan' },
      { destination: 'Agra', state: 'Uttar Pradesh' },
      { destination: 'Varanasi', state: 'Uttar Pradesh' },
      { destination: 'Rishikesh', state: 'Uttarakhand' },
      { destination: 'Manali', state: 'Himachal Pradesh' },
      { destination: 'Shimla', state: 'Himachal Pradesh' },
    ],
  },
  {
    region: 'West and Central India',
    destinations: [
      { destination: 'Goa', state: 'Goa' },
      { destination: 'Mumbai', state: 'Maharashtra' },
      { destination: 'Udaipur', state: 'Rajasthan' },
      { destination: 'Jodhpur', state: 'Rajasthan' },
      { destination: 'Bhopal', state: 'Madhya Pradesh' },
      { destination: 'Indore', state: 'Madhya Pradesh' },
    ],
  },
  {
    region: 'South India',
    destinations: [
      { destination: 'Bengaluru', state: 'Karnataka' },
      { destination: 'Mysuru', state: 'Karnataka' },
      { destination: 'Ooty', state: 'Tamil Nadu' },
      { destination: 'Munnar', state: 'Kerala' },
      { destination: 'Hyderabad', state: 'Telangana' },
      { destination: 'Puducherry', state: 'Puducherry' },
    ],
  },
];

export const ALL_SUPPORTED_DESTINATIONS: string[] = DESTINATION_CATALOG.flatMap(
  (group) => group.destinations.map((d) => d.destination)
);

const STATE_BY_DESTINATION: Record<string, string> = Object.fromEntries(
  DESTINATION_CATALOG.flatMap((group) =>
    group.destinations.map((d) => [d.destination, d.state])
  )
);

const CATEGORY_BY_INTEREST: Record<InterestCategory, CategoryTag> = {
  'Budget Food': 'Food',
  Heritage: 'Culture',
  Nature: 'Nature',
  Culture: 'Culture',
  Markets: 'Budget/Free',
};

const IMAGE_BY_CATEGORY: Record<CategoryTag, string> = {
  Culture: '/assets/places/culture.svg',
  Food: '/assets/places/food.svg',
  Nature: '/assets/places/nature.svg',
  'Budget/Free': '/assets/places/budget.svg',
};

const DESCRIPTION_NOTE_BY_INTEREST: Record<InterestCategory, string> = {
  'Budget Food':
    'Popular student-friendly meal and snack stop; cost is an approximate local budget estimate.',
  Heritage:
    'Historic landmark; approximate entry fee estimate shown (check site counters for current tickets).',
  Nature:
    'Scenic outdoor spot; approximate local entry or upkeep fee estimate shown where applicable.',
  Culture:
    'Cultural attraction or museum; approximate entry estimate shown (carry student ID for concessions).',
  Markets:
    'Bustling local bazaar; optional modest student spending estimate shown, browsing is free.',
};

/**
 * Structured offline curated Indian destinations dataset:
 * { id, destination, name, interest, estimated_cost (integer paise), visit_minutes }
 * 24 destinations across India, >= 10 distinct places each (265 total records).
 */
export const CURATED_PLACE_RECORDS: CuratedPlaceRecord[] = [
  // 1. Kolkata (East India)
  { id: 'kolkata-01', destination: 'Kolkata', name: 'Victoria Memorial', interest: 'Heritage', estimated_cost: 3000, visit_minutes: 120 },
  { id: 'kolkata-02', destination: 'Kolkata', name: 'Howrah Bridge', interest: 'Heritage', estimated_cost: 0, visit_minutes: 45 },
  { id: 'kolkata-03', destination: 'Kolkata', name: 'Indian Museum', interest: 'Culture', estimated_cost: 5000, visit_minutes: 120 },
  { id: 'kolkata-04', destination: 'Kolkata', name: 'Dakshineswar Kali Temple', interest: 'Culture', estimated_cost: 0, visit_minutes: 75 },
  { id: 'kolkata-05', destination: 'Kolkata', name: 'Prinsep Ghat', interest: 'Nature', estimated_cost: 0, visit_minutes: 60 },
  { id: 'kolkata-06', destination: 'Kolkata', name: 'College Street', interest: 'Markets', estimated_cost: 10000, visit_minutes: 90 },
  { id: 'kolkata-07', destination: 'Kolkata', name: 'Park Street food area', interest: 'Budget Food', estimated_cost: 20000, visit_minutes: 75 },
  { id: 'kolkata-08', destination: 'Kolkata', name: 'Kumartuli', interest: 'Culture', estimated_cost: 0, visit_minutes: 60 },
  { id: 'kolkata-09', destination: 'Kolkata', name: 'Marble Palace', interest: 'Heritage', estimated_cost: 0, visit_minutes: 90 },
  { id: 'kolkata-10', destination: 'Kolkata', name: 'Eco Park', interest: 'Nature', estimated_cost: 3000, visit_minutes: 150 },

  // 2. Jamshedpur (East India)
  { id: 'jamshedpur-01', destination: 'Jamshedpur', name: 'Jubilee Park', interest: 'Nature', estimated_cost: 0, visit_minutes: 90 },
  { id: 'jamshedpur-02', destination: 'Jamshedpur', name: 'Tata Steel Zoological Park', interest: 'Nature', estimated_cost: 4000, visit_minutes: 120 },
  { id: 'jamshedpur-03', destination: 'Jamshedpur', name: 'Dimna Lake', interest: 'Nature', estimated_cost: 0, visit_minutes: 120 },
  { id: 'jamshedpur-04', destination: 'Jamshedpur', name: 'Dalma Wildlife Sanctuary', interest: 'Nature', estimated_cost: 5000, visit_minutes: 180 },
  { id: 'jamshedpur-05', destination: 'Jamshedpur', name: 'Hudco Lake', interest: 'Nature', estimated_cost: 0, visit_minutes: 60 },
  { id: 'jamshedpur-06', destination: 'Jamshedpur', name: 'Bhuvaneshwari Temple', interest: 'Culture', estimated_cost: 0, visit_minutes: 60 },
  { id: 'jamshedpur-07', destination: 'Jamshedpur', name: 'Sir Dorabji Tata Park', interest: 'Heritage', estimated_cost: 0, visit_minutes: 60 },
  { id: 'jamshedpur-08', destination: 'Jamshedpur', name: 'Russi Modi Centre of Excellence', interest: 'Heritage', estimated_cost: 0, visit_minutes: 60 },
  { id: 'jamshedpur-09', destination: 'Jamshedpur', name: 'Jayanti Sarovar', interest: 'Nature', estimated_cost: 0, visit_minutes: 45 },
  { id: 'jamshedpur-10', destination: 'Jamshedpur', name: 'Rankini Mandir', interest: 'Culture', estimated_cost: 0, visit_minutes: 45 },
  { id: 'jamshedpur-11', destination: 'Jamshedpur', name: 'Sakchi Bazaar', interest: 'Markets', estimated_cost: 10000, visit_minutes: 75 },
  { id: 'jamshedpur-12', destination: 'Jamshedpur', name: 'Bistupur Litti & Chaat Stalls', interest: 'Budget Food', estimated_cost: 12000, visit_minutes: 60 },

  // 3. Darjeeling (East India)
  { id: 'darjeeling-01', destination: 'Darjeeling', name: 'Tiger Hill', interest: 'Nature', estimated_cost: 5000, visit_minutes: 90 },
  { id: 'darjeeling-02', destination: 'Darjeeling', name: 'Batasia Loop', interest: 'Heritage', estimated_cost: 2000, visit_minutes: 45 },
  { id: 'darjeeling-03', destination: 'Darjeeling', name: 'Darjeeling Himalayan Railway', interest: 'Heritage', estimated_cost: 10000, visit_minutes: 120 },
  { id: 'darjeeling-04', destination: 'Darjeeling', name: 'Peace Pagoda', interest: 'Culture', estimated_cost: 0, visit_minutes: 60 },
  { id: 'darjeeling-05', destination: 'Darjeeling', name: 'Happy Valley Tea Estate', interest: 'Culture', estimated_cost: 10000, visit_minutes: 90 },
  { id: 'darjeeling-06', destination: 'Darjeeling', name: 'Himalayan Mountaineering Institute', interest: 'Culture', estimated_cost: 6000, visit_minutes: 120 },
  { id: 'darjeeling-07', destination: 'Darjeeling', name: 'Rock Garden', interest: 'Nature', estimated_cost: 2000, visit_minutes: 75 },
  { id: 'darjeeling-08', destination: 'Darjeeling', name: 'Mall Road', interest: 'Markets', estimated_cost: 12000, visit_minutes: 90 },
  { id: 'darjeeling-09', destination: 'Darjeeling', name: 'Observatory Hill', interest: 'Heritage', estimated_cost: 0, visit_minutes: 60 },
  { id: 'darjeeling-10', destination: 'Darjeeling', name: 'Padmaja Naidu Himalayan Zoological Park', interest: 'Nature', estimated_cost: 6000, visit_minutes: 120 },
  { id: 'darjeeling-11', destination: 'Darjeeling', name: 'Chowrasta Momo & Thukpa Stalls', interest: 'Budget Food', estimated_cost: 14000, visit_minutes: 60 },

  // 4. Gangtok (East India)
  { id: 'gangtok-01', destination: 'Gangtok', name: 'MG Marg', interest: 'Markets', estimated_cost: 12000, visit_minutes: 90 },
  { id: 'gangtok-02', destination: 'Gangtok', name: 'Tsomgo Lake', interest: 'Nature', estimated_cost: 20000, visit_minutes: 180 },
  { id: 'gangtok-03', destination: 'Gangtok', name: 'Banjhakri Falls', interest: 'Nature', estimated_cost: 5000, visit_minutes: 90 },
  { id: 'gangtok-04', destination: 'Gangtok', name: 'Hanuman Tok', interest: 'Culture', estimated_cost: 0, visit_minutes: 60 },
  { id: 'gangtok-05', destination: 'Gangtok', name: 'Ganesh Tok', interest: 'Nature', estimated_cost: 0, visit_minutes: 45 },
  { id: 'gangtok-06', destination: 'Gangtok', name: 'Namgyal Institute of Tibetology', interest: 'Culture', estimated_cost: 2000, visit_minutes: 90 },
  { id: 'gangtok-07', destination: 'Gangtok', name: 'Do Drul Chorten', interest: 'Heritage', estimated_cost: 0, visit_minutes: 45 },
  { id: 'gangtok-08', destination: 'Gangtok', name: 'Tashi View Point', interest: 'Nature', estimated_cost: 0, visit_minutes: 60 },
  { id: 'gangtok-09', destination: 'Gangtok', name: 'Enchey Monastery', interest: 'Heritage', estimated_cost: 0, visit_minutes: 60 },
  { id: 'gangtok-10', destination: 'Gangtok', name: 'Flower Exhibition Centre', interest: 'Nature', estimated_cost: 2000, visit_minutes: 45 },
  { id: 'gangtok-11', destination: 'Gangtok', name: 'Lal Bazaar & Thukpa Stalls', interest: 'Budget Food', estimated_cost: 12000, visit_minutes: 60 },

  // 5. Bhubaneswar (East India)
  { id: 'bhubaneswar-01', destination: 'Bhubaneswar', name: 'Lingaraj Temple', interest: 'Heritage', estimated_cost: 0, visit_minutes: 90 },
  { id: 'bhubaneswar-02', destination: 'Bhubaneswar', name: 'Udayagiri Caves', interest: 'Heritage', estimated_cost: 2500, visit_minutes: 90 },
  { id: 'bhubaneswar-03', destination: 'Bhubaneswar', name: 'Khandagiri Caves', interest: 'Heritage', estimated_cost: 2500, visit_minutes: 90 },
  { id: 'bhubaneswar-04', destination: 'Bhubaneswar', name: 'Dhauli Shanti Stupa', interest: 'Culture', estimated_cost: 0, visit_minutes: 75 },
  { id: 'bhubaneswar-05', destination: 'Bhubaneswar', name: 'Nandankanan Zoological Park', interest: 'Nature', estimated_cost: 5000, visit_minutes: 180 },
  { id: 'bhubaneswar-06', destination: 'Bhubaneswar', name: 'Odisha State Museum', interest: 'Culture', estimated_cost: 2000, visit_minutes: 90 },
  { id: 'bhubaneswar-07', destination: 'Bhubaneswar', name: 'Mukteshwar Temple', interest: 'Heritage', estimated_cost: 0, visit_minutes: 60 },
  { id: 'bhubaneswar-08', destination: 'Bhubaneswar', name: 'Rajarani Temple', interest: 'Heritage', estimated_cost: 2500, visit_minutes: 60 },
  { id: 'bhubaneswar-09', destination: 'Bhubaneswar', name: 'Ekamra Haat', interest: 'Markets', estimated_cost: 10000, visit_minutes: 90 },
  { id: 'bhubaneswar-10', destination: 'Bhubaneswar', name: 'Bindusagar Lake', interest: 'Nature', estimated_cost: 0, visit_minutes: 45 },
  { id: 'bhubaneswar-11', destination: 'Bhubaneswar', name: 'Shahid Nagar Pakhala & Snack Stalls', interest: 'Budget Food', estimated_cost: 12000, visit_minutes: 60 },

  // 6. Puri (East India)
  { id: 'puri-01', destination: 'Puri', name: 'Jagannath Temple', interest: 'Heritage', estimated_cost: 0, visit_minutes: 90 },
  { id: 'puri-02', destination: 'Puri', name: 'Puri Beach', interest: 'Nature', estimated_cost: 0, visit_minutes: 90 },
  { id: 'puri-03', destination: 'Puri', name: 'Golden Beach', interest: 'Nature', estimated_cost: 2000, visit_minutes: 90 },
  { id: 'puri-04', destination: 'Puri', name: 'Chilika Lake day-trip viewpoint', interest: 'Nature', estimated_cost: 15000, visit_minutes: 180 },
  { id: 'puri-05', destination: 'Puri', name: 'Narendra Tank', interest: 'Heritage', estimated_cost: 0, visit_minutes: 45 },
  { id: 'puri-06', destination: 'Puri', name: 'Gundicha Temple', interest: 'Culture', estimated_cost: 1000, visit_minutes: 60 },
  { id: 'puri-07', destination: 'Puri', name: 'Raghurajpur Artist Village', interest: 'Culture', estimated_cost: 0, visit_minutes: 120 },
  { id: 'puri-08', destination: 'Puri', name: 'Swargadwar Market', interest: 'Markets', estimated_cost: 10000, visit_minutes: 75 },
  { id: 'puri-09', destination: 'Puri', name: 'Blue Flag Beach', interest: 'Nature', estimated_cost: 2000, visit_minutes: 90 },
  { id: 'puri-10', destination: 'Puri', name: 'Sudarshan Crafts Museum', interest: 'Culture', estimated_cost: 2000, visit_minutes: 60 },
  { id: 'puri-11', destination: 'Puri', name: 'Grand Road Khaja & Prasad Stalls', interest: 'Budget Food', estimated_cost: 10000, visit_minutes: 45 },

  // 7. Jaipur (North India)
  { id: 'jaipur-01', destination: 'Jaipur', name: 'Hawa Mahal', interest: 'Heritage', estimated_cost: 5000, visit_minutes: 60 },
  { id: 'jaipur-02', destination: 'Jaipur', name: 'Amber Fort', interest: 'Heritage', estimated_cost: 10000, visit_minutes: 150 },
  { id: 'jaipur-03', destination: 'Jaipur', name: 'City Palace', interest: 'Heritage', estimated_cost: 20000, visit_minutes: 120 },
  { id: 'jaipur-04', destination: 'Jaipur', name: 'Jantar Mantar', interest: 'Heritage', estimated_cost: 5000, visit_minutes: 90 },
  { id: 'jaipur-05', destination: 'Jaipur', name: 'Nahargarh Fort', interest: 'Nature', estimated_cost: 5000, visit_minutes: 120 },
  { id: 'jaipur-06', destination: 'Jaipur', name: 'Johari Bazaar', interest: 'Markets', estimated_cost: 12000, visit_minutes: 90 },
  { id: 'jaipur-07', destination: 'Jaipur', name: 'Masala Chowk', interest: 'Budget Food', estimated_cost: 18000, visit_minutes: 75 },
  { id: 'jaipur-08', destination: 'Jaipur', name: 'Albert Hall Museum', interest: 'Culture', estimated_cost: 4000, visit_minutes: 90 },
  { id: 'jaipur-09', destination: 'Jaipur', name: 'Patrika Gate', interest: 'Culture', estimated_cost: 0, visit_minutes: 45 },
  { id: 'jaipur-10', destination: 'Jaipur', name: 'Bapu Bazaar', interest: 'Markets', estimated_cost: 10000, visit_minutes: 90 },

  // 8. Agra (North India)
  { id: 'agra-01', destination: 'Agra', name: 'Taj Mahal', interest: 'Heritage', estimated_cost: 5000, visit_minutes: 150 },
  { id: 'agra-02', destination: 'Agra', name: 'Agra Fort', interest: 'Heritage', estimated_cost: 5000, visit_minutes: 120 },
  { id: 'agra-03', destination: 'Agra', name: 'Mehtab Bagh', interest: 'Nature', estimated_cost: 2500, visit_minutes: 60 },
  { id: 'agra-04', destination: 'Agra', name: 'Itmad-ud-Daulah', interest: 'Heritage', estimated_cost: 3000, visit_minutes: 75 },
  { id: 'agra-05', destination: 'Agra', name: "Akbar's Tomb", interest: 'Heritage', estimated_cost: 3000, visit_minutes: 90 },
  { id: 'agra-06', destination: 'Agra', name: 'Fatehpur Sikri', interest: 'Heritage', estimated_cost: 5000, visit_minutes: 180 },
  { id: 'agra-07', destination: 'Agra', name: 'Sadar Bazaar', interest: 'Markets', estimated_cost: 10000, visit_minutes: 90 },
  { id: 'agra-08', destination: 'Agra', name: 'Jama Masjid', interest: 'Culture', estimated_cost: 0, visit_minutes: 60 },
  { id: 'agra-09', destination: 'Agra', name: 'Chini Ka Rauza', interest: 'Heritage', estimated_cost: 0, visit_minutes: 45 },
  { id: 'agra-10', destination: 'Agra', name: 'Taj Nature Walk', interest: 'Nature', estimated_cost: 2000, visit_minutes: 75 },
  { id: 'agra-11', destination: 'Agra', name: 'Sadar Chaat Gali & Petha Lane', interest: 'Budget Food', estimated_cost: 12000, visit_minutes: 60 },

  // 9. Varanasi (North India)
  { id: 'varanasi-01', destination: 'Varanasi', name: 'Dashashwamedh Ghat', interest: 'Culture', estimated_cost: 0, visit_minutes: 90 },
  { id: 'varanasi-02', destination: 'Varanasi', name: 'Assi Ghat', interest: 'Culture', estimated_cost: 0, visit_minutes: 75 },
  { id: 'varanasi-03', destination: 'Varanasi', name: 'Manikarnika Ghat', interest: 'Heritage', estimated_cost: 0, visit_minutes: 60 },
  { id: 'varanasi-04', destination: 'Varanasi', name: 'Kashi Vishwanath Temple', interest: 'Heritage', estimated_cost: 0, visit_minutes: 90 },
  { id: 'varanasi-05', destination: 'Varanasi', name: 'Sarnath', interest: 'Heritage', estimated_cost: 2500, visit_minutes: 150 },
  { id: 'varanasi-06', destination: 'Varanasi', name: 'Banaras Hindu University', interest: 'Culture', estimated_cost: 0, visit_minutes: 90 },
  { id: 'varanasi-07', destination: 'Varanasi', name: 'Bharat Kala Bhavan', interest: 'Culture', estimated_cost: 2000, visit_minutes: 75 },
  { id: 'varanasi-08', destination: 'Varanasi', name: 'Ramnagar Fort', interest: 'Heritage', estimated_cost: 2000, visit_minutes: 90 },
  { id: 'varanasi-09', destination: 'Varanasi', name: 'Godowlia Market', interest: 'Markets', estimated_cost: 10000, visit_minutes: 90 },
  { id: 'varanasi-10', destination: 'Varanasi', name: 'Local street-food areas', interest: 'Budget Food', estimated_cost: 12000, visit_minutes: 60 },

  // 10. Rishikesh (North India)
  { id: 'rishikesh-01', destination: 'Rishikesh', name: 'Ram Jhula', interest: 'Heritage', estimated_cost: 0, visit_minutes: 45 },
  { id: 'rishikesh-02', destination: 'Rishikesh', name: 'Triveni Ghat', interest: 'Culture', estimated_cost: 0, visit_minutes: 60 },
  { id: 'rishikesh-03', destination: 'Rishikesh', name: 'Beatles Ashram', interest: 'Culture', estimated_cost: 15000, visit_minutes: 120 },
  { id: 'rishikesh-04', destination: 'Rishikesh', name: 'Neer Garh Waterfall', interest: 'Nature', estimated_cost: 3000, visit_minutes: 120 },
  { id: 'rishikesh-05', destination: 'Rishikesh', name: 'Parmarth Niketan', interest: 'Culture', estimated_cost: 0, visit_minutes: 75 },
  { id: 'rishikesh-06', destination: 'Rishikesh', name: 'Lakshman Jhula area', interest: 'Nature', estimated_cost: 0, visit_minutes: 60 },
  { id: 'rishikesh-07', destination: 'Rishikesh', name: 'Gita Bhawan', interest: 'Culture', estimated_cost: 0, visit_minutes: 60 },
  { id: 'rishikesh-08', destination: 'Rishikesh', name: 'Local Ganga-side cafes', interest: 'Budget Food', estimated_cost: 15000, visit_minutes: 60 },
  { id: 'rishikesh-09', destination: 'Rishikesh', name: 'Rishikesh local market', interest: 'Markets', estimated_cost: 10000, visit_minutes: 75 },
  { id: 'rishikesh-10', destination: 'Rishikesh', name: 'Swarg Ashram', interest: 'Nature', estimated_cost: 0, visit_minutes: 60 },

  // 11. Manali (North India)
  { id: 'manali-01', destination: 'Manali', name: 'Hadimba Temple', interest: 'Heritage', estimated_cost: 0, visit_minutes: 60 },
  { id: 'manali-02', destination: 'Manali', name: 'Old Manali', interest: 'Culture', estimated_cost: 0, visit_minutes: 90 },
  { id: 'manali-03', destination: 'Manali', name: 'Manu Temple', interest: 'Heritage', estimated_cost: 0, visit_minutes: 45 },
  { id: 'manali-04', destination: 'Manali', name: 'Vashisht Hot Springs', interest: 'Nature', estimated_cost: 0, visit_minutes: 75 },
  { id: 'manali-05', destination: 'Manali', name: 'Jogini Waterfall', interest: 'Nature', estimated_cost: 0, visit_minutes: 120 },
  { id: 'manali-06', destination: 'Manali', name: 'Mall Road', interest: 'Markets', estimated_cost: 12000, visit_minutes: 90 },
  { id: 'manali-07', destination: 'Manali', name: 'Van Vihar', interest: 'Nature', estimated_cost: 2000, visit_minutes: 60 },
  { id: 'manali-08', destination: 'Manali', name: 'Naggar Castle', interest: 'Heritage', estimated_cost: 3000, visit_minutes: 90 },
  { id: 'manali-09', destination: 'Manali', name: 'Tibetan Monastery', interest: 'Culture', estimated_cost: 0, visit_minutes: 45 },
  { id: 'manali-10', destination: 'Manali', name: 'Solang Valley', interest: 'Nature', estimated_cost: 10000, visit_minutes: 180 },
  { id: 'manali-11', destination: 'Manali', name: 'Old Manali Siddu & Momos Corners', interest: 'Budget Food', estimated_cost: 15000, visit_minutes: 60 },

  // 12. Shimla (North India)
  { id: 'shimla-01', destination: 'Shimla', name: 'The Ridge', interest: 'Culture', estimated_cost: 0, visit_minutes: 60 },
  { id: 'shimla-02', destination: 'Shimla', name: 'Mall Road', interest: 'Markets', estimated_cost: 12000, visit_minutes: 90 },
  { id: 'shimla-03', destination: 'Shimla', name: 'Jakhoo Temple', interest: 'Heritage', estimated_cost: 0, visit_minutes: 90 },
  { id: 'shimla-04', destination: 'Shimla', name: 'Christ Church', interest: 'Heritage', estimated_cost: 0, visit_minutes: 45 },
  { id: 'shimla-05', destination: 'Shimla', name: 'Kufri', interest: 'Nature', estimated_cost: 10000, visit_minutes: 180 },
  { id: 'shimla-06', destination: 'Shimla', name: 'Green Valley', interest: 'Nature', estimated_cost: 0, visit_minutes: 45 },
  { id: 'shimla-07', destination: 'Shimla', name: 'Indian Institute of Advanced Study', interest: 'Heritage', estimated_cost: 5000, visit_minutes: 90 },
  { id: 'shimla-08', destination: 'Shimla', name: 'Gaiety Theatre', interest: 'Culture', estimated_cost: 2000, visit_minutes: 60 },
  { id: 'shimla-09', destination: 'Shimla', name: 'Annandale', interest: 'Nature', estimated_cost: 2000, visit_minutes: 60 },
  { id: 'shimla-10', destination: 'Shimla', name: 'Lakkar Bazaar', interest: 'Markets', estimated_cost: 10000, visit_minutes: 75 },
  { id: 'shimla-11', destination: 'Shimla', name: 'Lower Bazaar Chana Kulcha Stalls', interest: 'Budget Food', estimated_cost: 10000, visit_minutes: 45 },

  // 13. Goa (West and Central India)
  { id: 'goa-01', destination: 'Goa', name: 'Baga Beach', interest: 'Nature', estimated_cost: 0, visit_minutes: 90 },
  { id: 'goa-02', destination: 'Goa', name: 'Calangute Beach', interest: 'Nature', estimated_cost: 0, visit_minutes: 90 },
  { id: 'goa-03', destination: 'Goa', name: 'Fort Aguada', interest: 'Heritage', estimated_cost: 2500, visit_minutes: 90 },
  { id: 'goa-04', destination: 'Goa', name: 'Chapora Fort', interest: 'Heritage', estimated_cost: 0, visit_minutes: 60 },
  { id: 'goa-05', destination: 'Goa', name: 'Anjuna Flea Market', interest: 'Markets', estimated_cost: 15000, visit_minutes: 120 },
  { id: 'goa-06', destination: 'Goa', name: 'Basilica of Bom Jesus', interest: 'Heritage', estimated_cost: 0, visit_minutes: 60 },
  { id: 'goa-07', destination: 'Goa', name: 'Dona Paula', interest: 'Nature', estimated_cost: 0, visit_minutes: 45 },
  { id: 'goa-08', destination: 'Goa', name: 'Fontainhas', interest: 'Culture', estimated_cost: 0, visit_minutes: 75 },
  { id: 'goa-09', destination: 'Goa', name: 'Miramar Beach', interest: 'Nature', estimated_cost: 0, visit_minutes: 60 },
  { id: 'goa-10', destination: 'Goa', name: 'Mapusa Market', interest: 'Markets', estimated_cost: 10000, visit_minutes: 90 },
  { id: 'goa-11', destination: 'Goa', name: 'Panjim Ros Omelette & Poi Carts', interest: 'Budget Food', estimated_cost: 12000, visit_minutes: 45 },

  // 14. Mumbai (West and Central India)
  { id: 'mumbai-01', destination: 'Mumbai', name: 'Gateway of India', interest: 'Heritage', estimated_cost: 0, visit_minutes: 45 },
  { id: 'mumbai-02', destination: 'Mumbai', name: 'Marine Drive', interest: 'Nature', estimated_cost: 0, visit_minutes: 60 },
  { id: 'mumbai-03', destination: 'Mumbai', name: 'Juhu Beach', interest: 'Nature', estimated_cost: 0, visit_minutes: 75 },
  { id: 'mumbai-04', destination: 'Mumbai', name: 'Elephanta Caves', interest: 'Heritage', estimated_cost: 4000, visit_minutes: 210 },
  { id: 'mumbai-05', destination: 'Mumbai', name: 'Chhatrapati Shivaji Maharaj Vastu Sangrahalaya', interest: 'Culture', estimated_cost: 8500, visit_minutes: 120 },
  { id: 'mumbai-06', destination: 'Mumbai', name: 'Bandra Fort', interest: 'Heritage', estimated_cost: 0, visit_minutes: 60 },
  { id: 'mumbai-07', destination: 'Mumbai', name: 'Haji Ali Dargah', interest: 'Culture', estimated_cost: 0, visit_minutes: 60 },
  { id: 'mumbai-08', destination: 'Mumbai', name: 'Colaba Causeway', interest: 'Markets', estimated_cost: 15000, visit_minutes: 90 },
  { id: 'mumbai-09', destination: 'Mumbai', name: 'Siddhivinayak Temple', interest: 'Culture', estimated_cost: 0, visit_minutes: 60 },
  { id: 'mumbai-10', destination: 'Mumbai', name: 'Hanging Gardens', interest: 'Nature', estimated_cost: 0, visit_minutes: 60 },
  { id: 'mumbai-11', destination: 'Mumbai', name: 'Chowpatty Vada Pav & Pav Bhaji Stalls', interest: 'Budget Food', estimated_cost: 15000, visit_minutes: 60 },

  // 15. Udaipur (West and Central India)
  { id: 'udaipur-01', destination: 'Udaipur', name: 'City Palace', interest: 'Heritage', estimated_cost: 15000, visit_minutes: 120 },
  { id: 'udaipur-02', destination: 'Udaipur', name: 'Lake Pichola', interest: 'Nature', estimated_cost: 0, visit_minutes: 90 },
  { id: 'udaipur-03', destination: 'Udaipur', name: 'Jagdish Temple', interest: 'Heritage', estimated_cost: 0, visit_minutes: 45 },
  { id: 'udaipur-04', destination: 'Udaipur', name: 'Saheliyon Ki Bari', interest: 'Nature', estimated_cost: 1000, visit_minutes: 60 },
  { id: 'udaipur-05', destination: 'Udaipur', name: 'Fateh Sagar Lake', interest: 'Nature', estimated_cost: 0, visit_minutes: 60 },
  { id: 'udaipur-06', destination: 'Udaipur', name: 'Bagore Ki Haveli', interest: 'Culture', estimated_cost: 6000, visit_minutes: 90 },
  { id: 'udaipur-07', destination: 'Udaipur', name: 'Sajjangarh Palace', interest: 'Heritage', estimated_cost: 6000, visit_minutes: 120 },
  { id: 'udaipur-08', destination: 'Udaipur', name: 'Gulab Bagh', interest: 'Nature', estimated_cost: 2500, visit_minutes: 60 },
  { id: 'udaipur-09', destination: 'Udaipur', name: 'Shilpgram', interest: 'Culture', estimated_cost: 3000, visit_minutes: 90 },
  { id: 'udaipur-10', destination: 'Udaipur', name: 'Bada Bazaar', interest: 'Markets', estimated_cost: 10000, visit_minutes: 75 },
  { id: 'udaipur-11', destination: 'Udaipur', name: 'Sukhadia Circle Chaat Street', interest: 'Budget Food', estimated_cost: 12000, visit_minutes: 60 },

  // 16. Jodhpur (West and Central India)
  { id: 'jodhpur-01', destination: 'Jodhpur', name: 'Mehrangarh Fort', interest: 'Heritage', estimated_cost: 10000, visit_minutes: 150 },
  { id: 'jodhpur-02', destination: 'Jodhpur', name: 'Jaswant Thada', interest: 'Heritage', estimated_cost: 3000, visit_minutes: 60 },
  { id: 'jodhpur-03', destination: 'Jodhpur', name: 'Umaid Bhawan Palace', interest: 'Heritage', estimated_cost: 3000, visit_minutes: 75 },
  { id: 'jodhpur-04', destination: 'Jodhpur', name: 'Toorji Ka Jhalra', interest: 'Heritage', estimated_cost: 0, visit_minutes: 45 },
  { id: 'jodhpur-05', destination: 'Jodhpur', name: 'Clock Tower Market', interest: 'Markets', estimated_cost: 10000, visit_minutes: 75 },
  { id: 'jodhpur-06', destination: 'Jodhpur', name: 'Mandore Gardens', interest: 'Nature', estimated_cost: 0, visit_minutes: 90 },
  { id: 'jodhpur-07', destination: 'Jodhpur', name: 'Rao Jodha Desert Rock Park', interest: 'Nature', estimated_cost: 10000, visit_minutes: 90 },
  { id: 'jodhpur-08', destination: 'Jodhpur', name: 'Kaylana Lake', interest: 'Nature', estimated_cost: 0, visit_minutes: 60 },
  { id: 'jodhpur-09', destination: 'Jodhpur', name: 'Blue City lanes', interest: 'Culture', estimated_cost: 0, visit_minutes: 90 },
  { id: 'jodhpur-10', destination: 'Jodhpur', name: 'Sardar Market', interest: 'Markets', estimated_cost: 10000, visit_minutes: 75 },
  { id: 'jodhpur-11', destination: 'Jodhpur', name: 'Mirchi Bada & Makhaniya Lassi Corner', interest: 'Budget Food', estimated_cost: 10000, visit_minutes: 45 },

  // 17. Bhopal (West and Central India)
  { id: 'bhopal-01', destination: 'Bhopal', name: 'Upper Lake', interest: 'Nature', estimated_cost: 0, visit_minutes: 90 },
  { id: 'bhopal-02', destination: 'Bhopal', name: 'Van Vihar National Park', interest: 'Nature', estimated_cost: 5000, visit_minutes: 150 },
  { id: 'bhopal-03', destination: 'Bhopal', name: 'Taj-ul-Masajid', interest: 'Heritage', estimated_cost: 0, visit_minutes: 60 },
  { id: 'bhopal-04', destination: 'Bhopal', name: 'Bharat Bhavan', interest: 'Culture', estimated_cost: 2000, visit_minutes: 90 },
  { id: 'bhopal-05', destination: 'Bhopal', name: 'State Museum', interest: 'Culture', estimated_cost: 2000, visit_minutes: 90 },
  { id: 'bhopal-06', destination: 'Bhopal', name: 'Gohar Mahal', interest: 'Heritage', estimated_cost: 0, visit_minutes: 60 },
  { id: 'bhopal-07', destination: 'Bhopal', name: 'Tribal Museum', interest: 'Culture', estimated_cost: 2000, visit_minutes: 120 },
  { id: 'bhopal-08', destination: 'Bhopal', name: 'Lower Lake', interest: 'Nature', estimated_cost: 0, visit_minutes: 60 },
  { id: 'bhopal-09', destination: 'Bhopal', name: 'Sair Sapata', interest: 'Nature', estimated_cost: 3000, visit_minutes: 90 },
  { id: 'bhopal-10', destination: 'Bhopal', name: 'Chowk Bazaar', interest: 'Markets', estimated_cost: 10000, visit_minutes: 75 },
  { id: 'bhopal-11', destination: 'Bhopal', name: 'Chatori Gali & Sulemani Chai Stop', interest: 'Budget Food', estimated_cost: 12000, visit_minutes: 60 },

  // 18. Indore (West and Central India)
  { id: 'indore-01', destination: 'Indore', name: 'Rajwada Palace', interest: 'Heritage', estimated_cost: 2000, visit_minutes: 75 },
  { id: 'indore-02', destination: 'Indore', name: 'Lal Bagh Palace', interest: 'Heritage', estimated_cost: 2000, visit_minutes: 90 },
  { id: 'indore-03', destination: 'Indore', name: 'Sarafa Bazaar', interest: 'Budget Food', estimated_cost: 15000, visit_minutes: 90 },
  { id: 'indore-04', destination: 'Indore', name: 'Chappan Dukan', interest: 'Budget Food', estimated_cost: 15000, visit_minutes: 75 },
  { id: 'indore-05', destination: 'Indore', name: 'Kanch Mandir', interest: 'Culture', estimated_cost: 0, visit_minutes: 45 },
  { id: 'indore-06', destination: 'Indore', name: 'Annapurna Temple', interest: 'Culture', estimated_cost: 0, visit_minutes: 45 },
  { id: 'indore-07', destination: 'Indore', name: 'Central Museum', interest: 'Culture', estimated_cost: 2000, visit_minutes: 90 },
  { id: 'indore-08', destination: 'Indore', name: 'Ralamandal Wildlife Sanctuary', interest: 'Nature', estimated_cost: 4000, visit_minutes: 120 },
  { id: 'indore-09', destination: 'Indore', name: 'Krishnapura Chhatris', interest: 'Heritage', estimated_cost: 0, visit_minutes: 45 },
  { id: 'indore-10', destination: 'Indore', name: 'Pipliyapala Regional Park', interest: 'Nature', estimated_cost: 2500, visit_minutes: 90 },
  { id: 'indore-11', destination: 'Indore', name: 'Sitlamata Bazaar', interest: 'Markets', estimated_cost: 10000, visit_minutes: 75 },

  // 19. Bengaluru (South India)
  { id: 'bengaluru-01', destination: 'Bengaluru', name: 'Lalbagh Botanical Garden', interest: 'Nature', estimated_cost: 3000, visit_minutes: 120 },
  { id: 'bengaluru-02', destination: 'Bengaluru', name: 'Cubbon Park', interest: 'Nature', estimated_cost: 0, visit_minutes: 90 },
  { id: 'bengaluru-03', destination: 'Bengaluru', name: 'Bangalore Palace', interest: 'Heritage', estimated_cost: 23000, visit_minutes: 90 },
  { id: 'bengaluru-04', destination: 'Bengaluru', name: 'Vidhana Soudha', interest: 'Heritage', estimated_cost: 0, visit_minutes: 45 },
  { id: 'bengaluru-05', destination: 'Bengaluru', name: 'ISKCON Temple', interest: 'Culture', estimated_cost: 0, visit_minutes: 60 },
  { id: 'bengaluru-06', destination: 'Bengaluru', name: "Tipu Sultan's Summer Palace", interest: 'Heritage', estimated_cost: 2000, visit_minutes: 60 },
  { id: 'bengaluru-07', destination: 'Bengaluru', name: 'KR Market', interest: 'Markets', estimated_cost: 8000, visit_minutes: 75 },
  { id: 'bengaluru-08', destination: 'Bengaluru', name: 'Commercial Street', interest: 'Markets', estimated_cost: 15000, visit_minutes: 90 },
  { id: 'bengaluru-09', destination: 'Bengaluru', name: 'Bannerghatta Biological Park', interest: 'Nature', estimated_cost: 10000, visit_minutes: 180 },
  { id: 'bengaluru-10', destination: 'Bengaluru', name: 'Ulsoor Lake', interest: 'Nature', estimated_cost: 0, visit_minutes: 60 },
  { id: 'bengaluru-11', destination: 'Bengaluru', name: 'VV Puram Food Street', interest: 'Budget Food', estimated_cost: 15000, visit_minutes: 75 },

  // 20. Mysuru (South India)
  { id: 'mysuru-01', destination: 'Mysuru', name: 'Mysore Palace', interest: 'Heritage', estimated_cost: 10000, visit_minutes: 120 },
  { id: 'mysuru-02', destination: 'Mysuru', name: 'Chamundi Hills', interest: 'Nature', estimated_cost: 0, visit_minutes: 90 },
  { id: 'mysuru-03', destination: 'Mysuru', name: 'Brindavan Gardens', interest: 'Nature', estimated_cost: 5000, visit_minutes: 120 },
  { id: 'mysuru-04', destination: 'Mysuru', name: "St. Philomena's Church", interest: 'Heritage', estimated_cost: 0, visit_minutes: 45 },
  { id: 'mysuru-05', destination: 'Mysuru', name: 'Jaganmohan Palace', interest: 'Culture', estimated_cost: 5000, visit_minutes: 75 },
  { id: 'mysuru-06', destination: 'Mysuru', name: 'Devaraja Market', interest: 'Markets', estimated_cost: 8000, visit_minutes: 75 },
  { id: 'mysuru-07', destination: 'Mysuru', name: 'Karanji Lake', interest: 'Nature', estimated_cost: 5000, visit_minutes: 90 },
  { id: 'mysuru-08', destination: 'Mysuru', name: 'Mysore Zoo', interest: 'Nature', estimated_cost: 10000, visit_minutes: 150 },
  { id: 'mysuru-09', destination: 'Mysuru', name: 'Railway Museum', interest: 'Culture', estimated_cost: 5000, visit_minutes: 75 },
  { id: 'mysuru-10', destination: 'Mysuru', name: 'Kukkarahalli Lake', interest: 'Nature', estimated_cost: 0, visit_minutes: 60 },
  { id: 'mysuru-11', destination: 'Mysuru', name: 'Mylari Dosa & Filter Coffee Lane', interest: 'Budget Food', estimated_cost: 10000, visit_minutes: 45 },

  // 21. Ooty (South India)
  { id: 'ooty-01', destination: 'Ooty', name: 'Ooty Lake', interest: 'Nature', estimated_cost: 2000, visit_minutes: 90 },
  { id: 'ooty-02', destination: 'Ooty', name: 'Botanical Garden', interest: 'Nature', estimated_cost: 5000, visit_minutes: 90 },
  { id: 'ooty-03', destination: 'Ooty', name: 'Doddabetta Peak', interest: 'Nature', estimated_cost: 1000, visit_minutes: 90 },
  { id: 'ooty-04', destination: 'Ooty', name: 'Rose Garden', interest: 'Nature', estimated_cost: 4000, visit_minutes: 60 },
  { id: 'ooty-05', destination: 'Ooty', name: 'Pykara Falls', interest: 'Nature', estimated_cost: 2000, visit_minutes: 90 },
  { id: 'ooty-06', destination: 'Ooty', name: 'Pykara Lake', interest: 'Nature', estimated_cost: 2000, visit_minutes: 90 },
  { id: 'ooty-07', destination: 'Ooty', name: 'Government Museum', interest: 'Culture', estimated_cost: 1000, visit_minutes: 60 },
  { id: 'ooty-08', destination: 'Ooty', name: 'Tea Factory', interest: 'Culture', estimated_cost: 1500, visit_minutes: 60 },
  { id: 'ooty-09', destination: 'Ooty', name: 'Avalanche Lake', interest: 'Nature', estimated_cost: 0, visit_minutes: 150 },
  { id: 'ooty-10', destination: 'Ooty', name: 'Toda Village', interest: 'Heritage', estimated_cost: 0, visit_minutes: 60 },
  { id: 'ooty-11', destination: 'Ooty', name: 'Ooty Municipal Market', interest: 'Markets', estimated_cost: 10000, visit_minutes: 60 },
  { id: 'ooty-12', destination: 'Ooty', name: 'Charring Cross Varkey & Tea Stalls', interest: 'Budget Food', estimated_cost: 10000, visit_minutes: 45 },

  // 22. Munnar (South India)
  { id: 'munnar-01', destination: 'Munnar', name: 'Eravikulam National Park', interest: 'Nature', estimated_cost: 20000, visit_minutes: 180 },
  { id: 'munnar-02', destination: 'Munnar', name: 'Mattupetty Dam', interest: 'Nature', estimated_cost: 2000, visit_minutes: 75 },
  { id: 'munnar-03', destination: 'Munnar', name: 'Echo Point', interest: 'Nature', estimated_cost: 0, visit_minutes: 60 },
  { id: 'munnar-04', destination: 'Munnar', name: 'Top Station', interest: 'Nature', estimated_cost: 0, visit_minutes: 120 },
  { id: 'munnar-05', destination: 'Munnar', name: 'Tea Museum', interest: 'Culture', estimated_cost: 12500, visit_minutes: 90 },
  { id: 'munnar-06', destination: 'Munnar', name: 'Kundala Lake', interest: 'Nature', estimated_cost: 0, visit_minutes: 75 },
  { id: 'munnar-07', destination: 'Munnar', name: 'Attukad Waterfalls', interest: 'Nature', estimated_cost: 0, visit_minutes: 90 },
  { id: 'munnar-08', destination: 'Munnar', name: 'Pothamedu Viewpoint', interest: 'Nature', estimated_cost: 0, visit_minutes: 60 },
  { id: 'munnar-09', destination: 'Munnar', name: 'Blossom Park', interest: 'Nature', estimated_cost: 2000, visit_minutes: 60 },
  { id: 'munnar-10', destination: 'Munnar', name: 'Chithirapuram', interest: 'Heritage', estimated_cost: 0, visit_minutes: 75 },
  { id: 'munnar-11', destination: 'Munnar', name: 'Munnar Town Spice Market', interest: 'Markets', estimated_cost: 12000, visit_minutes: 60 },
  { id: 'munnar-12', destination: 'Munnar', name: 'Town Cardamom Chai & Appam Stalls', interest: 'Budget Food', estimated_cost: 10000, visit_minutes: 45 },

  // 23. Hyderabad (South India)
  { id: 'hyderabad-01', destination: 'Hyderabad', name: 'Charminar', interest: 'Heritage', estimated_cost: 2500, visit_minutes: 60 },
  { id: 'hyderabad-02', destination: 'Hyderabad', name: 'Golconda Fort', interest: 'Heritage', estimated_cost: 2500, visit_minutes: 150 },
  { id: 'hyderabad-03', destination: 'Hyderabad', name: 'Hussain Sagar', interest: 'Nature', estimated_cost: 0, visit_minutes: 75 },
  { id: 'hyderabad-04', destination: 'Hyderabad', name: 'Salar Jung Museum', interest: 'Culture', estimated_cost: 5000, visit_minutes: 150 },
  { id: 'hyderabad-05', destination: 'Hyderabad', name: 'Chowmahalla Palace', interest: 'Heritage', estimated_cost: 8000, visit_minutes: 90 },
  { id: 'hyderabad-06', destination: 'Hyderabad', name: 'Qutb Shahi Tombs', interest: 'Heritage', estimated_cost: 1000, visit_minutes: 90 },
  { id: 'hyderabad-07', destination: 'Hyderabad', name: 'Birla Mandir', interest: 'Culture', estimated_cost: 0, visit_minutes: 60 },
  { id: 'hyderabad-08', destination: 'Hyderabad', name: 'Laad Bazaar', interest: 'Markets', estimated_cost: 12000, visit_minutes: 75 },
  { id: 'hyderabad-09', destination: 'Hyderabad', name: 'Shilparamam', interest: 'Culture', estimated_cost: 6000, visit_minutes: 90 },
  { id: 'hyderabad-10', destination: 'Hyderabad', name: 'Tank Bund', interest: 'Nature', estimated_cost: 0, visit_minutes: 60 },
  { id: 'hyderabad-11', destination: 'Hyderabad', name: 'Charminar Irani Chai & Biryani Stalls', interest: 'Budget Food', estimated_cost: 18000, visit_minutes: 60 },

  // 24. Puducherry (South India)
  { id: 'puducherry-01', destination: 'Puducherry', name: 'Promenade Beach', interest: 'Nature', estimated_cost: 0, visit_minutes: 60 },
  { id: 'puducherry-02', destination: 'Puducherry', name: 'Paradise Beach', interest: 'Nature', estimated_cost: 0, visit_minutes: 120 },
  { id: 'puducherry-03', destination: 'Puducherry', name: 'Auroville', interest: 'Culture', estimated_cost: 0, visit_minutes: 150 },
  { id: 'puducherry-04', destination: 'Puducherry', name: 'Sri Aurobindo Ashram', interest: 'Culture', estimated_cost: 0, visit_minutes: 60 },
  { id: 'puducherry-05', destination: 'Puducherry', name: 'White Town', interest: 'Heritage', estimated_cost: 0, visit_minutes: 90 },
  { id: 'puducherry-06', destination: 'Puducherry', name: 'Basilica of the Sacred Heart of Jesus', interest: 'Heritage', estimated_cost: 0, visit_minutes: 45 },
  { id: 'puducherry-07', destination: 'Puducherry', name: 'Bharathi Park', interest: 'Nature', estimated_cost: 0, visit_minutes: 45 },
  { id: 'puducherry-08', destination: 'Puducherry', name: 'Serenity Beach', interest: 'Nature', estimated_cost: 0, visit_minutes: 75 },
  { id: 'puducherry-09', destination: 'Puducherry', name: 'Goubert Market', interest: 'Markets', estimated_cost: 10000, visit_minutes: 75 },
  { id: 'puducherry-10', destination: 'Puducherry', name: 'Pondicherry Museum', interest: 'Culture', estimated_cost: 1000, visit_minutes: 75 },
  { id: 'puducherry-11', destination: 'Puducherry', name: 'Mission Street South Indian & Bakery Stops', interest: 'Budget Food', estimated_cost: 14000, visit_minutes: 60 },
];

export function toCuratedPlace(record: CuratedPlaceRecord): CuratedPlace {
  const category = CATEGORY_BY_INTEREST[record.interest];
  return {
    place_id: record.id,
    id: record.id,
    state: STATE_BY_DESTINATION[record.destination] ?? 'India',
    destination: record.destination,
    place_name: record.name,
    name: record.name,
    description: DESCRIPTION_NOTE_BY_INTEREST[record.interest],
    interest: record.interest,
    category,
    estimated_cost: record.estimated_cost,
    estimated_cost_paise: record.estimated_cost,
    visit_minutes: record.visit_minutes,
    visit_duration_minutes: record.visit_minutes,
    image_url: IMAGE_BY_CATEGORY[category],
  };
}

export const SAMPLE_PLACES: CuratedPlace[] =
  CURATED_PLACE_RECORDS.map(toCuratedPlace);
