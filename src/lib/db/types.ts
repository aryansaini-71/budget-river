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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      accounts: {
        Row: {
          archived: boolean
          bank: string | null
          created_at: string
          credit_limit_cents: number | null
          id: string
          last4: string | null
          nickname: string
          type: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archived?: boolean
          bank?: string | null
          created_at?: string
          credit_limit_cents?: number | null
          id?: string
          last4?: string | null
          nickname: string
          type: string
          updated_at?: string | null
          user_id?: string
        }
        Update: {
          archived?: boolean
          bank?: string | null
          created_at?: string
          credit_limit_cents?: number | null
          id?: string
          last4?: string | null
          nickname?: string
          type?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      allocation_overrides: {
        Row: {
          absorb_from: string
          amount_cents: number
          channel: string
          created_at: string
          id: string
          note: string | null
          pay_date: string
          schedule_id: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          absorb_from?: string
          amount_cents: number
          channel: string
          created_at?: string
          id?: string
          note?: string | null
          pay_date: string
          schedule_id: string
          updated_at?: string | null
          user_id?: string
        }
        Update: {
          absorb_from?: string
          amount_cents?: number
          channel?: string
          created_at?: string
          id?: string
          note?: string | null
          pay_date?: string
          schedule_id?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "allocation_overrides_schedule_id_user_id_fkey"
            columns: ["schedule_id", "user_id"]
            isOneToOne: false
            referencedRelation: "pay_schedules"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      bills: {
        Row: {
          account_id: string | null
          amount_cents: number
          anchor_date: string | null
          category: string | null
          created_at: string
          due_day: number | null
          due_month: number | null
          frequency: string
          id: string
          name: string
          set_aside_cents: number
          source: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          amount_cents: number
          anchor_date?: string | null
          category?: string | null
          created_at?: string
          due_day?: number | null
          due_month?: number | null
          frequency: string
          id?: string
          name: string
          set_aside_cents?: number
          source?: string
          updated_at?: string | null
          user_id?: string
        }
        Update: {
          account_id?: string | null
          amount_cents?: number
          anchor_date?: string | null
          category?: string | null
          created_at?: string
          due_day?: number | null
          due_month?: number | null
          frequency?: string
          id?: string
          name?: string
          set_aside_cents?: number
          source?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bills_account_id_user_id_fkey"
            columns: ["account_id", "user_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      category_limits: {
        Row: {
          category: string
          created_at: string
          id: string
          monthly_cents: number
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          id?: string
          monthly_cents: number
          updated_at?: string | null
          user_id?: string
        }
        Update: {
          category?: string
          created_at?: string
          id?: string
          monthly_cents?: number
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      challenges: {
        Row: {
          created_at: string
          days: number
          description: string
          id: string
          slug: string
          title: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          days: number
          description: string
          id?: string
          slug: string
          title: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string
          days?: number
          description?: string
          id?: string
          slug?: string
          title?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      debts: {
        Row: {
          account_id: string | null
          apr_bps: number
          balance_cents: number
          created_at: string
          due_day: number
          id: string
          kind: string
          min_payment_cents: number
          name: string
          original_balance_cents: number
          paid_off_at: string | null
          rank: number
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          apr_bps: number
          balance_cents: number
          created_at?: string
          due_day: number
          id?: string
          kind: string
          min_payment_cents: number
          name: string
          original_balance_cents: number
          paid_off_at?: string | null
          rank: number
          updated_at?: string | null
          user_id?: string
        }
        Update: {
          account_id?: string | null
          apr_bps?: number
          balance_cents?: number
          created_at?: string
          due_day?: number
          id?: string
          kind?: string
          min_payment_cents?: number
          name?: string
          original_balance_cents?: number
          paid_off_at?: string | null
          rank?: number
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "debts_account_id_user_id_fkey"
            columns: ["account_id", "user_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      essentials: {
        Row: {
          created_at: string
          id: string
          monthly_cents: number
          name: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          monthly_cents: number
          name: string
          updated_at?: string | null
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          monthly_cents?: number
          name?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      imports: {
        Row: {
          balance_check_ok: boolean | null
          bank: string | null
          created_at: string
          id: string
          period_end: string | null
          period_start: string | null
          status: string
          tx_count: number
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          balance_check_ok?: boolean | null
          bank?: string | null
          created_at?: string
          id?: string
          period_end?: string | null
          period_start?: string | null
          status?: string
          tx_count?: number
          updated_at?: string | null
          user_id?: string
        }
        Update: {
          balance_check_ok?: boolean | null
          bank?: string | null
          created_at?: string
          id?: string
          period_end?: string | null
          period_start?: string | null
          status?: string
          tx_count?: number
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      month_plans: {
        Row: {
          created_at: string
          engine_version: string
          id: string
          input_json: NonNullable<Json>
          month: number
          output_json: NonNullable<Json>
          status: string
          updated_at: string | null
          user_id: string
          year: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          engine_version: string
          id?: string
          input_json: NonNullable<Json>
          month: number
          output_json: NonNullable<Json>
          status?: string
          updated_at?: string | null
          user_id?: string
          year: number
        }
        Update: {
          created_at?: string
          engine_version?: string
          id?: string
          input_json?: NonNullable<Json>
          month?: number
          output_json?: NonNullable<Json>
          status?: string
          updated_at?: string | null
          user_id?: string
          year?: number
        }
        Relationships: []
      }
      movements: {
        Row: {
          amount_cents: number
          balance_after_cents: number | null
          bill_id: string | null
          channel: string | null
          created_at: string
          date: string
          debt_id: string | null
          goal_id: string | null
          id: string
          kind: string
          note: string | null
          pay_date: string | null
          schedule_id: string | null
          source: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          balance_after_cents?: number | null
          bill_id?: string | null
          channel?: string | null
          created_at?: string
          date: string
          debt_id?: string | null
          goal_id?: string | null
          id?: string
          kind: string
          note?: string | null
          pay_date?: string | null
          schedule_id?: string | null
          source?: string
          updated_at?: string | null
          user_id?: string
        }
        Update: {
          amount_cents?: number
          balance_after_cents?: number | null
          bill_id?: string | null
          channel?: string | null
          created_at?: string
          date?: string
          debt_id?: string | null
          goal_id?: string | null
          id?: string
          kind?: string
          note?: string | null
          pay_date?: string | null
          schedule_id?: string | null
          source?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "movements_bill_id_user_id_fkey"
            columns: ["bill_id", "user_id"]
            isOneToOne: false
            referencedRelation: "bills"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "movements_debt_id_user_id_fkey"
            columns: ["debt_id", "user_id"]
            isOneToOne: false
            referencedRelation: "debts"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "movements_goal_id_user_id_fkey"
            columns: ["goal_id", "user_id"]
            isOneToOne: false
            referencedRelation: "savings_goals"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "movements_schedule_id_user_id_fkey"
            columns: ["schedule_id", "user_id"]
            isOneToOne: false
            referencedRelation: "pay_schedules"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      pay_schedules: {
        Row: {
          account_id: string | null
          active: boolean
          amount_cents: number
          anchor_date: string
          created_at: string
          frequency: string
          id: string
          name: string
          semimonthly_pattern: string | null
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          active?: boolean
          amount_cents: number
          anchor_date: string
          created_at?: string
          frequency: string
          id?: string
          name: string
          semimonthly_pattern?: string | null
          updated_at?: string | null
          user_id?: string
        }
        Update: {
          account_id?: string | null
          active?: boolean
          amount_cents?: number
          anchor_date?: string
          created_at?: string
          frequency?: string
          id?: string
          name?: string
          semimonthly_pattern?: string | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pay_schedules_account_id_user_id_fkey"
            columns: ["account_id", "user_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      paycheck_overrides: {
        Row: {
          amount_cents: number | null
          created_at: string
          id: string
          new_date: string | null
          pay_date: string
          received: boolean
          schedule_id: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents?: number | null
          created_at?: string
          id?: string
          new_date?: string | null
          pay_date: string
          received?: boolean
          schedule_id: string
          updated_at?: string | null
          user_id?: string
        }
        Update: {
          amount_cents?: number | null
          created_at?: string
          id?: string
          new_date?: string | null
          pay_date?: string
          received?: boolean
          schedule_id?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "paycheck_overrides_schedule_id_user_id_fkey"
            columns: ["schedule_id", "user_id"]
            isOneToOne: false
            referencedRelation: "pay_schedules"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      pond: {
        Row: {
          balance_cents: number
          created_at: string
          id: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          balance_cents?: number
          created_at?: string
          id?: string
          updated_at?: string | null
          user_id?: string
        }
        Update: {
          balance_cents?: number
          created_at?: string
          id?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          bonus_rule: string
          created_at: string
          currency: string
          display_name: string | null
          onboarding_step: number
          plan_start_date: string | null
          pond_target_cents: number
          pool_start_cents: number | null
          timezone: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bonus_rule?: string
          created_at?: string
          currency?: string
          display_name?: string | null
          onboarding_step?: number
          plan_start_date?: string | null
          pond_target_cents?: number
          pool_start_cents?: number | null
          timezone?: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          bonus_rule?: string
          created_at?: string
          currency?: string
          display_name?: string | null
          onboarding_step?: number
          plan_start_date?: string | null
          pond_target_cents?: number
          pool_start_cents?: number | null
          timezone?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      recurring_merchants: {
        Row: {
          avg_amount_cents: number
          created_at: string
          id: string
          interval_days: number
          kind: string
          merchant_key: string
          status: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avg_amount_cents: number
          created_at?: string
          id?: string
          interval_days: number
          kind: string
          merchant_key: string
          status?: string
          updated_at?: string | null
          user_id?: string
        }
        Update: {
          avg_amount_cents?: number
          created_at?: string
          id?: string
          interval_days?: number
          kind?: string
          merchant_key?: string
          status?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      savings_goals: {
        Row: {
          created_at: string
          id: string
          is_default: boolean
          name: string
          rank: number
          saved_cents: number
          target_cents: number | null
          target_date: string | null
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_default?: boolean
          name: string
          rank?: number
          saved_cents?: number
          target_cents?: number | null
          target_date?: string | null
          updated_at?: string | null
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_default?: boolean
          name?: string
          rank?: number
          saved_cents?: number
          target_cents?: number | null
          target_date?: string | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      transactions: {
        Row: {
          account_id: string | null
          amount_cents: number
          category: string | null
          created_at: string
          date: string
          dedupe_hash: string
          description: string
          id: string
          import_id: string | null
          merchant_key: string | null
          note: string | null
          source: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          amount_cents: number
          category?: string | null
          created_at?: string
          date: string
          dedupe_hash: string
          description: string
          id?: string
          import_id?: string | null
          merchant_key?: string | null
          note?: string | null
          source?: string
          updated_at?: string | null
          user_id?: string
        }
        Update: {
          account_id?: string | null
          amount_cents?: number
          category?: string | null
          created_at?: string
          date?: string
          dedupe_hash?: string
          description?: string
          id?: string
          import_id?: string | null
          merchant_key?: string | null
          note?: string | null
          source?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transactions_account_id_user_id_fkey"
            columns: ["account_id", "user_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "transactions_import_id_user_id_fkey"
            columns: ["import_id", "user_id"]
            isOneToOne: false
            referencedRelation: "imports"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      user_challenges: {
        Row: {
          challenge_id: string
          created_at: string
          ends_on: string
          id: string
          starts_on: string
          status: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          challenge_id: string
          created_at?: string
          ends_on: string
          id?: string
          starts_on: string
          status?: string
          updated_at?: string | null
          user_id?: string
        }
        Update: {
          challenge_id?: string
          created_at?: string
          ends_on?: string
          id?: string
          starts_on?: string
          status?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_challenges_challenge_id_fkey"
            columns: ["challenge_id"]
            isOneToOne: false
            referencedRelation: "challenges"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      apply_movement: {
        Args: {
          p_amount_cents: number
          p_bill_id?: string
          p_channel?: string
          p_date: string
          p_debt_id?: string
          p_goal_id?: string
          p_kind: string
          p_note?: string
          p_pay_date?: string
          p_schedule_id?: string
          p_source?: string
        }
        Returns: string
      }
      correct_balance: {
        Args: {
          p_date: string
          p_id: string
          p_new_balance_cents: number
          p_note?: string
          p_target: string
        }
        Returns: string
      }
      reorder_debts: { Args: { p_ids: string[] }; Returns: undefined }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
