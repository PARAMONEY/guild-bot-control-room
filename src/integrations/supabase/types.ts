export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      apply_reports: {
        Row: {
          issues: NonNullable<Json>
          key: string
          ok: boolean
          reported_at: string
        }
        ComputedFields: never
        Insert: {
          issues?: NonNullable<Json>
          key: string
          ok: boolean
          reported_at?: string
        }
        Update: {
          issues?: NonNullable<Json>
          key?: string
          ok?: boolean
          reported_at?: string
        }
        Relationships: []
      }
      blocked_images: {
        Row: {
          active: boolean
          guild_id: string
          image_id: string
          name: string
          position: number
          preview: string
          starter: boolean
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          guild_id: string
          image_id: string
          name?: string
          position?: number
          preview?: string
          starter?: boolean
        }
        Update: {
          active?: boolean
          guild_id?: string
          image_id?: string
          name?: string
          position?: number
          preview?: string
          starter?: boolean
        }
        Relationships: []
      }
      bot_actions: {
        Row: {
          channel_id: string | null
          created_at: string
          finished_at: string | null
          guild_id: string
          id: string
          kind: string
          message: string
          panel: string | null
          payload: NonNullable<Json>
          requested_by: string
          status: string
        }
        ComputedFields: never
        Insert: {
          channel_id?: string | null
          created_at?: string
          finished_at?: string | null
          guild_id: string
          id?: string
          kind: string
          message?: string
          panel?: string | null
          payload?: NonNullable<Json>
          requested_by?: string
          status?: string
        }
        Update: {
          channel_id?: string | null
          created_at?: string
          finished_at?: string | null
          guild_id?: string
          id?: string
          kind?: string
          message?: string
          panel?: string | null
          payload?: NonNullable<Json>
          requested_by?: string
          status?: string
        }
        Relationships: []
      }
      bot_activity: {
        Row: {
          id: number
          state: NonNullable<Json>
          synced_at: string
        }
        ComputedFields: never
        Insert: {
          id?: number
          state?: NonNullable<Json>
          synced_at?: string
        }
        Update: {
          id?: number
          state?: NonNullable<Json>
          synced_at?: string
        }
        Relationships: []
      }
      bot_connections: {
        Row: {
          created_at: string
          created_by: string
          id: string
          last_sync_at: string | null
          token_hash: string
          token_hint: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          last_sync_at?: string | null
          token_hash: string
          token_hint: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          last_sync_at?: string | null
          token_hash?: string
          token_hint?: string
        }
        Relationships: []
      }
      bot_settings: {
        Row: {
          branding: NonNullable<Json>
          disabled_commands: string[]
          id: number
          nickname: string | null
          revision: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          branding?: NonNullable<Json>
          disabled_commands?: string[]
          id?: number
          nickname?: string | null
          revision?: number
          updated_at?: string
        }
        Update: {
          branding?: NonNullable<Json>
          disabled_commands?: string[]
          id?: number
          nickname?: string | null
          revision?: number
          updated_at?: string
        }
        Relationships: []
      }
      brand_images: {
        Row: {
          data_url: string
          kind: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          data_url: string
          kind: string
          updated_at?: string
        }
        Update: {
          data_url?: string
          kind?: string
          updated_at?: string
        }
        Relationships: []
      }
      card_previews: {
        Row: {
          action_id: string
          created_at: string
          image: string
          warnings: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          action_id: string
          created_at?: string
          image: string
          warnings?: NonNullable<Json>
        }
        Update: {
          action_id?: string
          created_at?: string
          image?: string
          warnings?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "card_previews_action_id_fkey"
            columns: ["action_id"]
            isOneToOne: true
            referencedRelation: "bot_actions"
            referencedColumns: ["id"]
          },
        ]
      }
      command_catalog: {
        Row: {
          description: string
          locked: boolean
          name: string
          subcommands: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          description?: string
          locked?: boolean
          name: string
          subcommands?: NonNullable<Json>
        }
        Update: {
          description?: string
          locked?: boolean
          name?: string
          subcommands?: NonNullable<Json>
        }
        Relationships: []
      }
      command_events: {
        Row: {
          avatar_url: string | null
          command: string
          event_key: string
          guild_id: string
          id: string
          occurred_at: string
          user_id: string
          username: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          command: string
          event_key: string
          guild_id: string
          id?: string
          occurred_at?: string
          user_id: string
          username?: string
        }
        Update: {
          avatar_url?: string | null
          command?: string
          event_key?: string
          guild_id?: string
          id?: string
          occurred_at?: string
          user_id?: string
          username?: string
        }
        Relationships: []
      }
      module_defaults: {
        Row: {
          document: NonNullable<Json>
          label: string
          module: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          document?: NonNullable<Json>
          label?: string
          module: string
          updated_at?: string
        }
        Update: {
          document?: NonNullable<Json>
          label?: string
          module?: string
          updated_at?: string
        }
        Relationships: []
      }
      module_settings: {
        Row: {
          document: NonNullable<Json>
          module: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          document: NonNullable<Json>
          module: string
          updated_at?: string
        }
        Update: {
          document?: NonNullable<Json>
          module?: string
          updated_at?: string
        }
        Relationships: []
      }
      server_snapshots: {
        Row: {
          analytics: NonNullable<Json>
          bot: NonNullable<Json>
          cases: NonNullable<Json>
          channels: NonNullable<Json>
          commands: NonNullable<Json>
          emojis: NonNullable<Json>
          giveaways: NonNullable<Json>
          guild: NonNullable<Json>
          guild_id: string
          image_filter: NonNullable<Json>
          leaderboard: NonNullable<Json>
          roles: NonNullable<Json>
          suggestions: NonNullable<Json>
          synced_at: string
          tickets: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          analytics?: NonNullable<Json>
          bot?: NonNullable<Json>
          cases?: NonNullable<Json>
          channels?: NonNullable<Json>
          commands?: NonNullable<Json>
          emojis?: NonNullable<Json>
          giveaways?: NonNullable<Json>
          guild?: NonNullable<Json>
          guild_id: string
          image_filter?: NonNullable<Json>
          leaderboard?: NonNullable<Json>
          roles?: NonNullable<Json>
          suggestions?: NonNullable<Json>
          synced_at?: string
          tickets?: NonNullable<Json>
        }
        Update: {
          analytics?: NonNullable<Json>
          bot?: NonNullable<Json>
          cases?: NonNullable<Json>
          channels?: NonNullable<Json>
          commands?: NonNullable<Json>
          emojis?: NonNullable<Json>
          giveaways?: NonNullable<Json>
          guild?: NonNullable<Json>
          guild_id?: string
          image_filter?: NonNullable<Json>
          leaderboard?: NonNullable<Json>
          roles?: NonNullable<Json>
          suggestions?: NonNullable<Json>
          synced_at?: string
          tickets?: NonNullable<Json>
        }
        Relationships: []
      }
      team_invites: {
        Row: {
          created_at: string
          email: string
          invited_by: string
          role: Database["public"]["Enums"]["app_role"]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          invited_by: string
          role: Database["public"]["Enums"]["app_role"]
        }
        Update: {
          created_at?: string
          email?: string
          invited_by?: string
          role?: Database["public"]["Enums"]["app_role"]
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      can_edit: { Args: { _user_id: string }; Returns: boolean }
      can_view: { Args: { _user_id: string }; Returns: boolean }
      claim_team_access: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      command_usage: { Args: { _days: number; _guild: string }; Returns: Json }
      grant_team_access: {
        Args: { _email: string; _role: Database["public"]["Enums"]["app_role"] }
        Returns: undefined
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      list_team: {
        Args: Record<PropertyKey, never>
        Returns: {
          email: string
          joined: boolean
          role: Database["public"]["Enums"]["app_role"]
        }[]
      }
      revoke_team_access: { Args: { _email: string }; Returns: undefined }
    }
    Enums: {
      app_role: "admin" | "editor" | "viewer"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "editor", "viewer"],
    },
  },
} as const
