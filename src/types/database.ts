export type SupabaseTripRow = {
  id: string;
  user_id: string | null;
  source_city: string;
  destination: string;
  departure_date: string;
  return_date: string;
  budget_paise: number;
  number_of_travellers: number;
  travel_mode: string | null;
  travel_preferences: string[];
  created_at: string;
  updated_at: string;
};

export type SupabaseTripInsert = {
  id?: string;
  user_id?: string | null;
  source_city: string;
  destination: string;
  departure_date: string;
  return_date: string;
  budget_paise: number;
  number_of_travellers?: number;
  travel_mode?: string | null;
  travel_preferences?: string[];
  created_at?: string;
  updated_at?: string;
};

export type SupabaseTripUpdate = {
  id?: string;
  user_id?: string | null;
  source_city?: string;
  destination?: string;
  departure_date?: string;
  return_date?: string;
  budget_paise?: number;
  number_of_travellers?: number;
  travel_mode?: string | null;
  travel_preferences?: string[];
  created_at?: string;
  updated_at?: string;
};

export type SupabasePlaceRow = {
  id: string;
  name: string;
  city: string;
  country: string | null;
  category: string | null;
  description: string | null;
  estimated_cost_paise: number;
  image_url: string | null;
  latitude: number | null;
  longitude: number | null;
  created_at: string;
};

export type SupabasePlaceInsert = {
  id?: string;
  name: string;
  city: string;
  country?: string | null;
  category?: string | null;
  description?: string | null;
  estimated_cost_paise?: number;
  image_url?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  created_at?: string;
};

export type SupabasePlaceUpdate = Partial<SupabasePlaceInsert>;

export type SupabaseItineraryItemRow = {
  id: string;
  trip_id: string;
  place_id: string | null;
  activity_name: string;
  visit_date: string;
  start_time: string | null;
  end_time: string | null;
  estimated_cost_paise: number;
  notes: string | null;
  sequence_number: number | null;
  created_at: string;
};

export type SupabaseItineraryItemInsert = {
  id?: string;
  trip_id: string;
  place_id?: string | null;
  activity_name: string;
  visit_date: string;
  start_time?: string | null;
  end_time?: string | null;
  estimated_cost_paise?: number;
  notes?: string | null;
  sequence_number?: number | null;
  created_at?: string;
};

export type SupabaseItineraryItemUpdate = Partial<SupabaseItineraryItemInsert>;

export type SupabaseDatabase = {
  public: {
    Tables: {
      trips: {
        Row: SupabaseTripRow;
        Insert: SupabaseTripInsert;
        Update: SupabaseTripUpdate;
        Relationships: [];
      };
      places: {
        Row: SupabasePlaceRow;
        Insert: SupabasePlaceInsert;
        Update: SupabasePlaceUpdate;
        Relationships: [];
      };
      itinerary_items: {
        Row: SupabaseItineraryItemRow;
        Insert: SupabaseItineraryItemInsert;
        Update: SupabaseItineraryItemUpdate;
        Relationships: [
          {
            foreignKeyName: 'itinerary_items_trip_id_fkey';
            columns: ['trip_id'];
            isOneToOne: false;
            referencedRelation: 'trips';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'itinerary_items_place_id_fkey';
            columns: ['place_id'];
            isOneToOne: false;
            referencedRelation: 'places';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      [_ in never]: never;
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};
