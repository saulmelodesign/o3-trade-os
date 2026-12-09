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
      abm_accounts: {
        Row: {
          cluster: string | null
          company_id: string | null
          created_at: string
          dossier: NonNullable<Json>
          id: string
          phase: string | null
          primary_contact_id: string | null
          program_id: string | null
          tenant_id: string
          wave: number | null
        }
        ComputedFields: never
        Insert: {
          cluster?: string | null
          company_id?: string | null
          created_at?: string
          dossier?: NonNullable<Json>
          id?: string
          phase?: string | null
          primary_contact_id?: string | null
          program_id?: string | null
          tenant_id: string
          wave?: number | null
        }
        Update: {
          cluster?: string | null
          company_id?: string | null
          created_at?: string
          dossier?: NonNullable<Json>
          id?: string
          phase?: string | null
          primary_contact_id?: string | null
          program_id?: string | null
          tenant_id?: string
          wave?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "abm_accounts_tenant_id_company_id_fkey"
            columns: ["tenant_id", "company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "abm_accounts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "abm_accounts_tenant_id_primary_contact_id_fkey"
            columns: ["tenant_id", "primary_contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      abm_programs: {
        Row: {
          cluster: string | null
          created_at: string
          id: string
          kit_cost: number
          name: string
          owners: NonNullable<Json>
          presenter: string | null
          target_total: number
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          cluster?: string | null
          created_at?: string
          id?: string
          kit_cost?: number
          name: string
          owners?: NonNullable<Json>
          presenter?: string | null
          target_total?: number
          tenant_id: string
        }
        Update: {
          cluster?: string | null
          created_at?: string
          id?: string
          kit_cost?: number
          name?: string
          owners?: NonNullable<Json>
          presenter?: string | null
          target_total?: number
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "abm_programs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      abm_shipments: {
        Row: {
          account_id: string
          address_snapshot: NonNullable<Json>
          address_version: number | null
          contact_id: string
          cost: number
          created_at: string
          delivered_at: string | null
          gift: string
          id: string
          responsible: string | null
          shipped_at: string | null
          status: string
          tenant_id: string
          tracking: string | null
        }
        ComputedFields: never
        Insert: {
          account_id: string
          address_snapshot: NonNullable<Json>
          address_version?: number | null
          contact_id: string
          cost?: number
          created_at?: string
          delivered_at?: string | null
          gift: string
          id?: string
          responsible?: string | null
          shipped_at?: string | null
          status?: string
          tenant_id: string
          tracking?: string | null
        }
        Update: {
          account_id?: string
          address_snapshot?: NonNullable<Json>
          address_version?: number | null
          contact_id?: string
          cost?: number
          created_at?: string
          delivered_at?: string | null
          gift?: string
          id?: string
          responsible?: string | null
          shipped_at?: string | null
          status?: string
          tenant_id?: string
          tracking?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "abm_shipments_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "abm_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "abm_shipments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      abm_stakeholders: {
        Row: {
          account_id: string
          contact_id: string
          id: string
          power_role: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          contact_id: string
          id?: string
          power_role?: string
          tenant_id: string
        }
        Update: {
          account_id?: string
          contact_id?: string
          id?: string
          power_role?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "abm_stakeholders_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "abm_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "abm_stakeholders_contact_fk"
            columns: ["tenant_id", "contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "abm_stakeholders_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      abm_touches: {
        Row: {
          account_id: string
          channel: string
          done_at: string | null
          id: string
          name: string
          position: number
          status: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          channel: string
          done_at?: string | null
          id?: string
          name: string
          position: number
          status?: string
          tenant_id: string
        }
        Update: {
          account_id?: string
          channel?: string
          done_at?: string | null
          id?: string
          name?: string
          position?: number
          status?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "abm_touches_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "abm_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "abm_touches_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      access_email_requests: {
        Row: {
          created_at: string
          email_hash: string
          id: number
          ip_hash: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email_hash: string
          id?: never
          ip_hash: string
        }
        Update: {
          created_at?: string
          email_hash?: string
          id?: never
          ip_hash?: string
        }
        Relationships: []
      }
      activities: {
        Row: {
          actor_id: string | null
          contact_id: string | null
          deal_id: string | null
          description: string
          id: string
          kind: string
          occurred_at: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          contact_id?: string | null
          deal_id?: string | null
          description: string
          id?: string
          kind: string
          occurred_at?: string
          tenant_id: string
        }
        Update: {
          actor_id?: string | null
          contact_id?: string | null
          deal_id?: string | null
          description?: string
          id?: string
          kind?: string
          occurred_at?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "activities_tenant_id_contact_id_fkey"
            columns: ["tenant_id", "contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "activities_tenant_id_deal_id_fkey"
            columns: ["tenant_id", "deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "activities_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_versions: {
        Row: {
          auto_enabled: boolean
          config: NonNullable<Json>
          created_at: string
          created_by: string | null
          id: string
          status: string
          tenant_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          auto_enabled?: boolean
          config?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          id?: string
          status?: string
          tenant_id: string
          version: number
        }
        Update: {
          auto_enabled?: boolean
          config?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          id?: string
          status?: string
          tenant_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "agent_versions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_generations: {
        Row: {
          created_at: string
          credits_used: number
          generated_content: string
          generation_type: string
          id: string
          playbook_id: string | null
          prompt: string
          prompt_hash: string
          source_id: string | null
          source_type: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          credits_used?: number
          generated_content: string
          generation_type: string
          id?: string
          playbook_id?: string | null
          prompt: string
          prompt_hash: string
          source_id?: string | null
          source_type?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          credits_used?: number
          generated_content?: string
          generation_type?: string
          id?: string
          playbook_id?: string | null
          prompt?: string
          prompt_hash?: string
          source_id?: string | null
          source_type?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_generations_playbook_id_fkey"
            columns: ["playbook_id"]
            isOneToOne: false
            referencedRelation: "ai_playbooks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_generations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_playbook: {
        Row: {
          active: boolean
          category: string
          content: string
          created_at: string
          group_id: string | null
          id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          category?: string
          content: string
          created_at?: string
          group_id?: string | null
          id?: string
          title: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          category?: string
          content?: string
          created_at?: string
          group_id?: string | null
          id?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      ai_playbooks: {
        Row: {
          analyst_can_edit: boolean
          authorized_for_analysts: boolean
          community_id: string | null
          context_scope: string
          created_at: string
          created_by: string | null
          default_responses: NonNullable<Json>
          id: string
          instructions: string
          name: string
          objective: string | null
          rules: NonNullable<Json>
          status: string
          tone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          analyst_can_edit?: boolean
          authorized_for_analysts?: boolean
          community_id?: string | null
          context_scope?: string
          created_at?: string
          created_by?: string | null
          default_responses?: NonNullable<Json>
          id?: string
          instructions: string
          name: string
          objective?: string | null
          rules?: NonNullable<Json>
          status?: string
          tone?: string | null
          updated_at?: string
        }
        Update: {
          analyst_can_edit?: boolean
          authorized_for_analysts?: boolean
          community_id?: string | null
          context_scope?: string
          created_at?: string
          created_by?: string | null
          default_responses?: NonNullable<Json>
          id?: string
          instructions?: string
          name?: string
          objective?: string | null
          rules?: NonNullable<Json>
          status?: string
          tone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_playbooks_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_playbooks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_runs: {
        Row: {
          agent_version: number | null
          cost_estimate: number
          created_at: string
          id: string
          kind: string
          latency_ms: number | null
          model: string | null
          output: Json | null
          result: string | null
          sources: Json | null
          tenant_id: string
          tokens_in: number | null
          tokens_out: number | null
        }
        ComputedFields: never
        Insert: {
          agent_version?: number | null
          cost_estimate?: number
          created_at?: string
          id?: string
          kind: string
          latency_ms?: number | null
          model?: string | null
          output?: Json | null
          result?: string | null
          sources?: Json | null
          tenant_id: string
          tokens_in?: number | null
          tokens_out?: number | null
        }
        Update: {
          agent_version?: number | null
          cost_estimate?: number
          created_at?: string
          id?: string
          kind?: string
          latency_ms?: number | null
          model?: string | null
          output?: Json | null
          result?: string | null
          sources?: Json | null
          tenant_id?: string
          tokens_in?: number | null
          tokens_out?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_runs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      app_logs: {
        Row: {
          created_at: string
          id: string
          level: string
          message: string | null
          meta: NonNullable<Json>
          scope: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          level?: string
          message?: string | null
          meta?: NonNullable<Json>
          scope?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          level?: string
          message?: string | null
          meta?: NonNullable<Json>
          scope?: string | null
        }
        Relationships: []
      }
      appointment_deliveries: {
        Row: {
          appointment_id: string
          channel: string
          created_at: string
          id: string
          kind: string
          provider_id: string | null
          reason: string | null
          recipient: string
          status: string
          tenant_id: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          appointment_id: string
          channel: string
          created_at?: string
          id?: string
          kind: string
          provider_id?: string | null
          reason?: string | null
          recipient: string
          status?: string
          tenant_id: string
          updated_at?: string
          version: number
        }
        Update: {
          appointment_id?: string
          channel?: string
          created_at?: string
          id?: string
          kind?: string
          provider_id?: string | null
          reason?: string | null
          recipient?: string
          status?: string
          tenant_id?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "appointment_deliveries_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointment_deliveries_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      appointments: {
        Row: {
          attendance: string | null
          calendar_mode: string
          contact_id: string | null
          conversation_id: string | null
          created_at: string
          deal_id: string | null
          description: string | null
          ends_at: string
          external_event_id: string | null
          hold_until: string | null
          id: string
          location: string | null
          meeting_url: string | null
          owner_membership_id: string | null
          public_token: string | null
          replaced_by: string | null
          starts_at: string
          status: string
          tenant_id: string
          title: string
          token_expires_at: string | null
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          attendance?: string | null
          calendar_mode?: string
          contact_id?: string | null
          conversation_id?: string | null
          created_at?: string
          deal_id?: string | null
          description?: string | null
          ends_at: string
          external_event_id?: string | null
          hold_until?: string | null
          id?: string
          location?: string | null
          meeting_url?: string | null
          owner_membership_id?: string | null
          public_token?: string | null
          replaced_by?: string | null
          starts_at: string
          status?: string
          tenant_id: string
          title: string
          token_expires_at?: string | null
          updated_at?: string
          version?: number
        }
        Update: {
          attendance?: string | null
          calendar_mode?: string
          contact_id?: string | null
          conversation_id?: string | null
          created_at?: string
          deal_id?: string | null
          description?: string | null
          ends_at?: string
          external_event_id?: string | null
          hold_until?: string | null
          id?: string
          location?: string | null
          meeting_url?: string | null
          owner_membership_id?: string | null
          public_token?: string | null
          replaced_by?: string | null
          starts_at?: string
          status?: string
          tenant_id?: string
          title?: string
          token_expires_at?: string | null
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "appointments_contact_fk"
            columns: ["tenant_id", "contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "appointments_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_owner_membership_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      baas_calculator_runs: {
        Row: {
          created_at: string
          id: string
          inputs: NonNullable<Json>
          name: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          inputs: NonNullable<Json>
          name?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          inputs?: NonNullable<Json>
          name?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      campaign_recipients: {
        Row: {
          campaign_id: string
          chat_key: string
          contact_id: string | null
          id: string
          label: string | null
          outbox_key: string | null
          reason: string | null
          status: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          chat_key: string
          contact_id?: string | null
          id?: string
          label?: string | null
          outbox_key?: string | null
          reason?: string | null
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          campaign_id?: string
          chat_key?: string
          contact_id?: string | null
          id?: string
          label?: string | null
          outbox_key?: string | null
          reason?: string | null
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_recipients_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_recipients_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      campaigns: {
        Row: {
          content_version: number
          created_at: string
          id: string
          name: string
          rules: NonNullable<Json>
          scheduled_at: string | null
          status: string
          target_type: string
          template: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          content_version?: number
          created_at?: string
          id?: string
          name: string
          rules?: NonNullable<Json>
          scheduled_at?: string | null
          status?: string
          target_type?: string
          template?: string
          tenant_id: string
        }
        Update: {
          content_version?: number
          created_at?: string
          id?: string
          name?: string
          rules?: NonNullable<Json>
          scheduled_at?: string | null
          status?: string
          target_type?: string
          template?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaigns_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      carrosseis: {
        Row: {
          audience: string | null
          caption: string | null
          checklist: NonNullable<Json>
          cover_image_url: string | null
          created_at: string
          cta: string | null
          cta_type: string | null
          density: string | null
          id: string
          narrative_type: string | null
          objective: string | null
          promise: string | null
          segment: string
          slide_count: number
          slides: NonNullable<Json>
          sources: NonNullable<Json>
          status: string
          thesis: string | null
          title: string
          tone: string | null
          updated_at: string
          user_id: string
          visual_style: string | null
        }
        ComputedFields: never
        Insert: {
          audience?: string | null
          caption?: string | null
          checklist?: NonNullable<Json>
          cover_image_url?: string | null
          created_at?: string
          cta?: string | null
          cta_type?: string | null
          density?: string | null
          id?: string
          narrative_type?: string | null
          objective?: string | null
          promise?: string | null
          segment: string
          slide_count?: number
          slides?: NonNullable<Json>
          sources?: NonNullable<Json>
          status?: string
          thesis?: string | null
          title: string
          tone?: string | null
          updated_at?: string
          user_id: string
          visual_style?: string | null
        }
        Update: {
          audience?: string | null
          caption?: string | null
          checklist?: NonNullable<Json>
          cover_image_url?: string | null
          created_at?: string
          cta?: string | null
          cta_type?: string | null
          density?: string | null
          id?: string
          narrative_type?: string | null
          objective?: string | null
          promise?: string | null
          segment?: string
          slide_count?: number
          slides?: NonNullable<Json>
          sources?: NonNullable<Json>
          status?: string
          thesis?: string | null
          title?: string
          tone?: string | null
          updated_at?: string
          user_id?: string
          visual_style?: string | null
        }
        Relationships: []
      }
      communities: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          name: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "communities_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      community_groups: {
        Row: {
          category: string | null
          chat_key: string
          created_at: string
          id: string
          insights: Json | null
          monitored: boolean
          mood_at: string | null
          mood_index: number | null
          mood_label: string | null
          name: string
          owner_name: string | null
          summary: string | null
          summary_at: string | null
          tags: string[]
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          chat_key: string
          created_at?: string
          id?: string
          insights?: Json | null
          monitored?: boolean
          mood_at?: string | null
          mood_index?: number | null
          mood_label?: string | null
          name: string
          owner_name?: string | null
          summary?: string | null
          summary_at?: string | null
          tags?: string[]
          tenant_id: string
        }
        Update: {
          category?: string | null
          chat_key?: string
          created_at?: string
          id?: string
          insights?: Json | null
          monitored?: boolean
          mood_at?: string | null
          mood_index?: number | null
          mood_label?: string | null
          name?: string
          owner_name?: string | null
          summary?: string | null
          summary_at?: string | null
          tags?: string[]
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_groups_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      community_member_profile: {
        Row: {
          birthday: string | null
          created_at: string
          display_name: string | null
          notes: string | null
          phone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          birthday?: string | null
          created_at?: string
          display_name?: string | null
          notes?: string | null
          phone: string
          updated_at?: string
        }
        Update: {
          birthday?: string | null
          created_at?: string
          display_name?: string | null
          notes?: string | null
          phone?: string
          updated_at?: string
        }
        Relationships: []
      }
      community_members: {
        Row: {
          community_id: string
          created_at: string
          last_interaction_at: string | null
          member_id: string
          tags: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          community_id: string
          created_at?: string
          last_interaction_at?: string | null
          member_id: string
          tags?: string[]
          updated_at?: string
        }
        Update: {
          community_id?: string
          created_at?: string
          last_interaction_at?: string | null
          member_id?: string
          tags?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_members_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_members_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "gcom_members"
            referencedColumns: ["id"]
          },
        ]
      }
      community_posts: {
        Row: {
          approved_by: string | null
          body: string
          created_at: string
          group_id: string
          id: string
          scheduled_at: string | null
          status: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          approved_by?: string | null
          body: string
          created_at?: string
          group_id: string
          id?: string
          scheduled_at?: string | null
          status?: string
          tenant_id: string
        }
        Update: {
          approved_by?: string | null
          body?: string
          created_at?: string
          group_id?: string
          id?: string
          scheduled_at?: string | null
          status?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_posts_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "community_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_posts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      community_welcome: {
        Row: {
          enabled: boolean
          group_id: string
          template: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          group_id: string
          template?: string
          updated_at?: string
        }
        Update: {
          enabled?: boolean
          group_id?: string
          template?: string
          updated_at?: string
        }
        Relationships: []
      }
      companies: {
        Row: {
          annual_revenue: number | null
          city: string | null
          cnpj: string | null
          created_at: string
          currency: string
          description: string | null
          domain: string | null
          employees: number | null
          hubspot_id: string | null
          id: string
          legal_name: string | null
          name: string
          segment: string | null
          state: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          annual_revenue?: number | null
          city?: string | null
          cnpj?: string | null
          created_at?: string
          currency?: string
          description?: string | null
          domain?: string | null
          employees?: number | null
          hubspot_id?: string | null
          id?: string
          legal_name?: string | null
          name: string
          segment?: string | null
          state?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          annual_revenue?: number | null
          city?: string | null
          cnpj?: string | null
          created_at?: string
          currency?: string
          description?: string | null
          domain?: string | null
          employees?: number | null
          hubspot_id?: string | null
          id?: string
          legal_name?: string | null
          name?: string
          segment?: string | null
          state?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "companies_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      company_contacts: {
        Row: {
          company_id: string
          contact_id: string
          created_at: string
          id: string
          is_primary: boolean
          role: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          contact_id: string
          created_at?: string
          id?: string
          is_primary?: boolean
          role?: string | null
          tenant_id: string
        }
        Update: {
          company_id?: string
          contact_id?: string
          created_at?: string
          id?: string
          is_primary?: boolean
          role?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_contacts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_contacts_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_contacts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_delivery_addresses: {
        Row: {
          city: string | null
          complement: string | null
          confirmation_status: string
          confirmed_at: string | null
          confirmed_by: string | null
          contact_id: string
          country: string | null
          created_at: string
          district: string | null
          id: string
          instructions: string | null
          number: string | null
          postal_code: string | null
          recipient: string | null
          state: string | null
          street: string | null
          tenant_id: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          city?: string | null
          complement?: string | null
          confirmation_status?: string
          confirmed_at?: string | null
          confirmed_by?: string | null
          contact_id: string
          country?: string | null
          created_at?: string
          district?: string | null
          id?: string
          instructions?: string | null
          number?: string | null
          postal_code?: string | null
          recipient?: string | null
          state?: string | null
          street?: string | null
          tenant_id: string
          updated_at?: string
          version?: number
        }
        Update: {
          city?: string | null
          complement?: string | null
          confirmation_status?: string
          confirmed_at?: string | null
          confirmed_by?: string | null
          contact_id?: string
          country?: string | null
          created_at?: string
          district?: string | null
          id?: string
          instructions?: string | null
          number?: string | null
          postal_code?: string | null
          recipient?: string | null
          state?: string | null
          street?: string | null
          tenant_id?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "contact_delivery_addresses_tenant_id_contact_id_fkey"
            columns: ["tenant_id", "contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      contact_identities: {
        Row: {
          channel: string
          contact_id: string
          created_at: string
          id: string
          normalized_value: string
          provider: string | null
          tenant_id: string
          verification_state: string
        }
        ComputedFields: never
        Insert: {
          channel: string
          contact_id: string
          created_at?: string
          id?: string
          normalized_value: string
          provider?: string | null
          tenant_id: string
          verification_state?: string
        }
        Update: {
          channel?: string
          contact_id?: string
          created_at?: string
          id?: string
          normalized_value?: string
          provider?: string | null
          tenant_id?: string
          verification_state?: string
        }
        Relationships: [
          {
            foreignKeyName: "contact_identities_tenant_id_contact_id_fkey"
            columns: ["tenant_id", "contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      contact_preferences: {
        Row: {
          channel: string
          contact_id: string
          evidence_at: string
          id: string
          legal_basis: string | null
          purpose: string
          source: string | null
          status: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          channel: string
          contact_id: string
          evidence_at?: string
          id?: string
          legal_basis?: string | null
          purpose: string
          source?: string | null
          status: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          channel?: string
          contact_id?: string
          evidence_at?: string
          id?: string
          legal_basis?: string | null
          purpose?: string
          source?: string | null
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contact_preferences_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contact_preferences_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_privacy_events: {
        Row: {
          contact_id: string
          cookie_consent: string
          created_at: string
          displayed_text: string
          id: string
          legal_basis: string | null
          marketing_opt_in: boolean | null
          occurred_at: string
          page_url: string
          policy_url: string
          privacy_text: string
          submission_key: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          contact_id: string
          cookie_consent?: string
          created_at?: string
          displayed_text?: string
          id?: string
          legal_basis?: string | null
          marketing_opt_in?: boolean | null
          occurred_at?: string
          page_url?: string
          policy_url?: string
          privacy_text?: string
          submission_key: string
          tenant_id: string
        }
        Update: {
          contact_id?: string
          cookie_consent?: string
          created_at?: string
          displayed_text?: string
          id?: string
          legal_basis?: string | null
          marketing_opt_in?: boolean | null
          occurred_at?: string
          page_url?: string
          policy_url?: string
          privacy_text?: string
          submission_key?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "contact_privacy_events_tenant_id_contact_id_fkey"
            columns: ["tenant_id", "contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "contact_privacy_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      contacts: {
        Row: {
          archived_at: string | null
          company_id: string | null
          created_at: string
          hubspot_id: string | null
          id: string
          last_conversion_at: string | null
          lifecycle: string
          name: string
          opted_out_at: string | null
          owner_id: string | null
          role: string | null
          score: number
          source_first: string | null
          source_last: string | null
          status: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          company_id?: string | null
          created_at?: string
          hubspot_id?: string | null
          id?: string
          last_conversion_at?: string | null
          lifecycle?: string
          name: string
          opted_out_at?: string | null
          owner_id?: string | null
          role?: string | null
          score?: number
          source_first?: string | null
          source_last?: string | null
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          company_id?: string | null
          created_at?: string
          hubspot_id?: string | null
          id?: string
          last_conversion_at?: string | null
          lifecycle?: string
          name?: string
          opted_out_at?: string | null
          owner_id?: string | null
          role?: string | null
          score?: number
          source_first?: string | null
          source_last?: string | null
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contacts_tenant_id_company_id_fkey"
            columns: ["tenant_id", "company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "contacts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          ai_generation_token: string | null
          awaiting_reply: boolean
          chat_key: string
          contact_id: string | null
          created_at: string
          handling: string
          id: string
          integration_id: string | null
          is_group: boolean
          last_message_at: string | null
          last_preview: string | null
          owner_name: string | null
          queue: string
          status: string
          tenant_id: string
          title: string | null
          unread: number
        }
        ComputedFields: never
        Insert: {
          ai_generation_token?: string | null
          awaiting_reply?: boolean
          chat_key: string
          contact_id?: string | null
          created_at?: string
          handling?: string
          id?: string
          integration_id?: string | null
          is_group?: boolean
          last_message_at?: string | null
          last_preview?: string | null
          owner_name?: string | null
          queue?: string
          status?: string
          tenant_id: string
          title?: string | null
          unread?: number
        }
        Update: {
          ai_generation_token?: string | null
          awaiting_reply?: boolean
          chat_key?: string
          contact_id?: string | null
          created_at?: string
          handling?: string
          id?: string
          integration_id?: string | null
          is_group?: boolean
          last_message_at?: string | null
          last_preview?: string | null
          owner_name?: string | null
          queue?: string
          status?: string
          tenant_id?: string
          title?: string | null
          unread?: number
        }
        Relationships: [
          {
            foreignKeyName: "conversations_contact_fk"
            columns: ["tenant_id", "contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "conversations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      credit_usage: {
        Row: {
          action_type: string
          created_at: string
          credits_used: number
          id: string
          reference_id: string | null
          reference_type: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action_type: string
          created_at?: string
          credits_used?: number
          id?: string
          reference_id?: string | null
          reference_type?: string | null
          user_id?: string | null
        }
        Update: {
          action_type?: string
          created_at?: string
          credits_used?: number
          id?: string
          reference_id?: string | null
          reference_type?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "credit_usage_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_select_fields: {
        Row: {
          archived: boolean
          created_at: string
          description: string | null
          entity_type: string
          field_type: string
          group_name: string
          id: string
          internal_name: string
          label: string
          multiple: boolean
          position: number
          read_only: boolean
          required: boolean
          required_stage_ids: string[]
          source_label: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          archived?: boolean
          created_at?: string
          description?: string | null
          entity_type: string
          field_type?: string
          group_name?: string
          id?: string
          internal_name: string
          label: string
          multiple?: boolean
          position?: number
          read_only?: boolean
          required?: boolean
          required_stage_ids?: string[]
          source_label?: string | null
          tenant_id: string
        }
        Update: {
          archived?: boolean
          created_at?: string
          description?: string | null
          entity_type?: string
          field_type?: string
          group_name?: string
          id?: string
          internal_name?: string
          label?: string
          multiple?: boolean
          position?: number
          read_only?: boolean
          required?: boolean
          required_stage_ids?: string[]
          source_label?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_select_fields_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_select_values: {
        Row: {
          field_id: string
          record_id: string
          tenant_id: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          field_id: string
          record_id: string
          tenant_id: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Update: {
          field_id?: string
          record_id?: string
          tenant_id?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "crm_select_values_field_id_fkey"
            columns: ["field_id"]
            isOneToOne: false
            referencedRelation: "crm_select_fields"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_select_values_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      deal_contacts: {
        Row: {
          buying_role: string | null
          contact_id: string
          deal_id: string
          is_primary: boolean
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          buying_role?: string | null
          contact_id: string
          deal_id: string
          is_primary?: boolean
          tenant_id: string
        }
        Update: {
          buying_role?: string | null
          contact_id?: string
          deal_id?: string
          is_primary?: boolean
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "deal_contacts_tenant_id_contact_id_fkey"
            columns: ["tenant_id", "contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "deal_contacts_tenant_id_deal_id_fkey"
            columns: ["tenant_id", "deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      deal_stage_history: {
        Row: {
          actor_id: string | null
          changed_at: string
          deal_id: string
          from_stage_id: string | null
          from_status: string | null
          id: string
          tenant_id: string
          to_stage_id: string | null
          to_status: string | null
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          changed_at?: string
          deal_id: string
          from_stage_id?: string | null
          from_status?: string | null
          id?: string
          tenant_id: string
          to_stage_id?: string | null
          to_status?: string | null
        }
        Update: {
          actor_id?: string | null
          changed_at?: string
          deal_id?: string
          from_stage_id?: string | null
          from_status?: string | null
          id?: string
          tenant_id?: string
          to_stage_id?: string | null
          to_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "deal_stage_history_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deal_stage_history_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      deals: {
        Row: {
          action_plan: string | null
          amount: number | null
          closed_at: string | null
          company_id: string | null
          created_at: string
          currency: string
          expected_close_at: string | null
          hubspot_id: string | null
          id: string
          loss_reason: string | null
          mrr_amount: number | null
          next_step: string | null
          next_step_due_at: string | null
          owner_id: string | null
          owner_name: string | null
          pipeline_id: string
          primary_contact_id: string | null
          priority: string | null
          renewal_at: string | null
          setup_amount: number | null
          source: string | null
          stage_id: string
          status: string
          summary: string | null
          tenant_id: string
          title: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          action_plan?: string | null
          amount?: number | null
          closed_at?: string | null
          company_id?: string | null
          created_at?: string
          currency?: string
          expected_close_at?: string | null
          hubspot_id?: string | null
          id?: string
          loss_reason?: string | null
          mrr_amount?: number | null
          next_step?: string | null
          next_step_due_at?: string | null
          owner_id?: string | null
          owner_name?: string | null
          pipeline_id: string
          primary_contact_id?: string | null
          priority?: string | null
          renewal_at?: string | null
          setup_amount?: number | null
          source?: string | null
          stage_id: string
          status?: string
          summary?: string | null
          tenant_id: string
          title: string
          updated_at?: string
          version?: number
        }
        Update: {
          action_plan?: string | null
          amount?: number | null
          closed_at?: string | null
          company_id?: string | null
          created_at?: string
          currency?: string
          expected_close_at?: string | null
          hubspot_id?: string | null
          id?: string
          loss_reason?: string | null
          mrr_amount?: number | null
          next_step?: string | null
          next_step_due_at?: string | null
          owner_id?: string | null
          owner_name?: string | null
          pipeline_id?: string
          primary_contact_id?: string | null
          priority?: string | null
          renewal_at?: string | null
          setup_amount?: number | null
          source?: string | null
          stage_id?: string
          status?: string
          summary?: string | null
          tenant_id?: string
          title?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "deals_tenant_id_company_id_fkey"
            columns: ["tenant_id", "company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "deals_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deals_tenant_id_pipeline_id_fkey"
            columns: ["tenant_id", "pipeline_id"]
            isOneToOne: false
            referencedRelation: "pipelines"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "deals_tenant_id_primary_contact_id_fkey"
            columns: ["tenant_id", "primary_contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "deals_tenant_id_stage_id_fkey"
            columns: ["tenant_id", "stage_id"]
            isOneToOne: false
            referencedRelation: "stages"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      email_campaigns: {
        Row: {
          audience: NonNullable<Json>
          confirmed_at: string | null
          confirmed_by: string | null
          created_at: string
          created_by: string | null
          id: string
          name: string
          scheduled_at: string | null
          status: string
          template_id: string | null
          template_version: number | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          audience?: NonNullable<Json>
          confirmed_at?: string | null
          confirmed_by?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          scheduled_at?: string | null
          status?: string
          template_id?: string | null
          template_version?: number | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          audience?: NonNullable<Json>
          confirmed_at?: string | null
          confirmed_by?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          scheduled_at?: string | null
          status?: string
          template_id?: string | null
          template_version?: number | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_campaigns_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "email_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_campaigns_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      email_events: {
        Row: {
          created_at: string
          email: string | null
          id: string
          payload: Json | null
          processed_at: string | null
          provider_event_id: string
          provider_id: string | null
          tenant_id: string | null
          type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          id?: string
          payload?: Json | null
          processed_at?: string | null
          provider_event_id: string
          provider_id?: string | null
          tenant_id?: string | null
          type: string
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          payload?: Json | null
          processed_at?: string | null
          provider_event_id?: string
          provider_id?: string | null
          tenant_id?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      email_recipients: {
        Row: {
          attempts: number
          campaign_id: string | null
          clicked_at: string | null
          contact_id: string | null
          created_at: string
          created_by: string | null
          email: string
          html: string | null
          id: string
          idempotency_key: string
          kind: string
          lease_until: string | null
          opened_at: string | null
          provider_id: string | null
          purpose: string | null
          reason: string | null
          related: NonNullable<Json>
          run_at: string
          status: string
          subject: string | null
          tenant_id: string
          text_body: string | null
          unsubscribe_token: string
          unsubscribed_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          campaign_id?: string | null
          clicked_at?: string | null
          contact_id?: string | null
          created_at?: string
          created_by?: string | null
          email: string
          html?: string | null
          id?: string
          idempotency_key: string
          kind: string
          lease_until?: string | null
          opened_at?: string | null
          provider_id?: string | null
          purpose?: string | null
          reason?: string | null
          related?: NonNullable<Json>
          run_at?: string
          status?: string
          subject?: string | null
          tenant_id: string
          text_body?: string | null
          unsubscribe_token?: string
          unsubscribed_at?: string | null
          updated_at?: string
        }
        Update: {
          attempts?: number
          campaign_id?: string | null
          clicked_at?: string | null
          contact_id?: string | null
          created_at?: string
          created_by?: string | null
          email?: string
          html?: string | null
          id?: string
          idempotency_key?: string
          kind?: string
          lease_until?: string | null
          opened_at?: string | null
          provider_id?: string | null
          purpose?: string | null
          reason?: string | null
          related?: NonNullable<Json>
          run_at?: string
          status?: string
          subject?: string | null
          tenant_id?: string
          text_body?: string | null
          unsubscribe_token?: string
          unsubscribed_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_recipients_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "email_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_recipients_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_recipients_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      email_suppressions: {
        Row: {
          created_at: string
          email: string
          id: string
          reason: string
          source: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          reason: string
          source?: string | null
          tenant_id: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          reason?: string
          source?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_suppressions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      email_template_versions: {
        Row: {
          blocks: Json | null
          created_at: string
          created_by: string | null
          html: string | null
          id: string
          mode: string
          preheader: string | null
          subject: string
          template_id: string
          tenant_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          blocks?: Json | null
          created_at?: string
          created_by?: string | null
          html?: string | null
          id?: string
          mode: string
          preheader?: string | null
          subject: string
          template_id: string
          tenant_id: string
          version: number
        }
        Update: {
          blocks?: Json | null
          created_at?: string
          created_by?: string | null
          html?: string | null
          id?: string
          mode?: string
          preheader?: string | null
          subject?: string
          template_id?: string
          tenant_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "email_template_versions_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "email_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_template_versions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      email_templates: {
        Row: {
          archived: boolean
          created_at: string
          current_version: number
          id: string
          kind: string
          name: string
          purpose: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived?: boolean
          created_at?: string
          current_version?: number
          id?: string
          kind: string
          name: string
          purpose?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          archived?: boolean
          created_at?: string
          current_version?: number
          id?: string
          kind?: string
          name?: string
          purpose?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_templates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      email_test_sends: {
        Row: {
          attempt_key: string
          created_at: string
          error: string | null
          id: string
          provider_id: string | null
          recipient: string
          status: string
          tenant_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempt_key: string
          created_at?: string
          error?: string | null
          id?: string
          provider_id?: string | null
          recipient: string
          status?: string
          tenant_id: string
          user_id: string
        }
        Update: {
          attempt_key?: string
          created_at?: string
          error?: string | null
          id?: string
          provider_id?: string | null
          recipient?: string
          status?: string
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_test_sends_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      enrollments: {
        Row: {
          appointment_id: string | null
          contact_id: string
          created_at: string
          id: string
          sequence_id: string
          status: string
          step_index: number
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          appointment_id?: string | null
          contact_id: string
          created_at?: string
          id?: string
          sequence_id: string
          status?: string
          step_index?: number
          tenant_id: string
        }
        Update: {
          appointment_id?: string | null
          contact_id?: string
          created_at?: string
          id?: string
          sequence_id?: string
          status?: string
          step_index?: number
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "enrollments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      evaluation_cases: {
        Row: {
          approved: boolean
          category: string
          created_at: string
          expected: string
          id: string
          input: string
          last_output: Json | null
          last_pass: boolean | null
          last_run_at: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          approved?: boolean
          category: string
          created_at?: string
          expected: string
          id?: string
          input: string
          last_output?: Json | null
          last_pass?: boolean | null
          last_run_at?: string | null
          tenant_id: string
        }
        Update: {
          approved?: boolean
          category?: string
          created_at?: string
          expected?: string
          id?: string
          input?: string
          last_output?: Json | null
          last_pass?: boolean | null
          last_run_at?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "evaluation_cases_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      event_registrations: {
        Row: {
          checked_in_at: string | null
          checkin_token: string
          contact_id: string
          created_at: string
          id: string
          page_id: string
          status: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          checked_in_at?: string | null
          checkin_token?: string
          contact_id: string
          created_at?: string
          id?: string
          page_id: string
          status?: string
          tenant_id: string
        }
        Update: {
          checked_in_at?: string | null
          checkin_token?: string
          contact_id?: string
          created_at?: string
          id?: string
          page_id?: string
          status?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_registrations_contact_fk"
            columns: ["tenant_id", "contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "event_registrations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      forecast_submissions: {
        Row: {
          amount: number
          created_at: string
          created_by: string
          id: string
          membership_id: string
          metric: string
          note: string | null
          quarter: number
          tenant_id: string
          year: number
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          created_by: string
          id?: string
          membership_id: string
          metric: string
          note?: string | null
          quarter: number
          tenant_id: string
          year: number
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string
          id?: string
          membership_id?: string
          metric?: string
          note?: string | null
          quarter?: number
          tenant_id?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "forecast_submissions_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "forecast_submissions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      form_submissions: {
        Row: {
          contact_id: string | null
          created_at: string
          data: NonNullable<Json>
          id: string
          idempotency_key: string
          origin: string
          page_id: string | null
          source: NonNullable<Json>
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          contact_id?: string | null
          created_at?: string
          data: NonNullable<Json>
          id?: string
          idempotency_key: string
          origin?: string
          page_id?: string | null
          source?: NonNullable<Json>
          tenant_id: string
        }
        Update: {
          contact_id?: string | null
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          idempotency_key?: string
          origin?: string
          page_id?: string | null
          source?: NonNullable<Json>
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "form_submissions_contact_fk"
            columns: ["tenant_id", "contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "form_submissions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      forum_evidence: {
        Row: {
          author: string | null
          code: string
          conversation_id: string | null
          created_at: string
          excerpt: string | null
          id: string
          line_ref: string | null
          message_id: string | null
          occurrence_codes: string[]
          origin: string
          partner_id: string | null
          role: string | null
          sent_at: string | null
          source: string | null
          tenant_id: string
          triage_status: string | null
        }
        ComputedFields: never
        Insert: {
          author?: string | null
          code: string
          conversation_id?: string | null
          created_at?: string
          excerpt?: string | null
          id?: string
          line_ref?: string | null
          message_id?: string | null
          occurrence_codes?: string[]
          origin?: string
          partner_id?: string | null
          role?: string | null
          sent_at?: string | null
          source?: string | null
          tenant_id: string
          triage_status?: string | null
        }
        Update: {
          author?: string | null
          code?: string
          conversation_id?: string | null
          created_at?: string
          excerpt?: string | null
          id?: string
          line_ref?: string | null
          message_id?: string | null
          occurrence_codes?: string[]
          origin?: string
          partner_id?: string | null
          role?: string | null
          sent_at?: string | null
          source?: string | null
          tenant_id?: string
          triage_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "forum_evidence_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "forum_partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "forum_evidence_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      forum_occurrences: {
        Row: {
          ai_notes: string | null
          area: string | null
          blockers: string | null
          category: string | null
          channel: string | null
          code: string
          created_at: string
          criticality: number | null
          description: string | null
          environment: string | null
          evidence_refs: string | null
          first_report_at: string | null
          first_response_at: string | null
          fix_deadline: string | null
          human_validation: string
          id: string
          last_source_update: string | null
          needs_review: boolean
          next_action: string | null
          normalization_confirmed: string | null
          occurrence_type: string | null
          origin: string
          partner_id: string | null
          partner_name: string | null
          product: string | null
          recurrence: string | null
          recurring_theme: string | null
          regulatory_risk: string | null
          relevant_theme: string | null
          root_cause: string | null
          sla_text: string | null
          solution: string | null
          subcategory: string | null
          synthesis: string | null
          tenant_id: string
          theme_status: string | null
          updated_at: string
          updated_by: string | null
          validation_note: string | null
        }
        ComputedFields: never
        Insert: {
          ai_notes?: string | null
          area?: string | null
          blockers?: string | null
          category?: string | null
          channel?: string | null
          code: string
          created_at?: string
          criticality?: number | null
          description?: string | null
          environment?: string | null
          evidence_refs?: string | null
          first_report_at?: string | null
          first_response_at?: string | null
          fix_deadline?: string | null
          human_validation?: string
          id?: string
          last_source_update?: string | null
          needs_review?: boolean
          next_action?: string | null
          normalization_confirmed?: string | null
          occurrence_type?: string | null
          origin?: string
          partner_id?: string | null
          partner_name?: string | null
          product?: string | null
          recurrence?: string | null
          recurring_theme?: string | null
          regulatory_risk?: string | null
          relevant_theme?: string | null
          root_cause?: string | null
          sla_text?: string | null
          solution?: string | null
          subcategory?: string | null
          synthesis?: string | null
          tenant_id: string
          theme_status?: string | null
          updated_at?: string
          updated_by?: string | null
          validation_note?: string | null
        }
        Update: {
          ai_notes?: string | null
          area?: string | null
          blockers?: string | null
          category?: string | null
          channel?: string | null
          code?: string
          created_at?: string
          criticality?: number | null
          description?: string | null
          environment?: string | null
          evidence_refs?: string | null
          first_report_at?: string | null
          first_response_at?: string | null
          fix_deadline?: string | null
          human_validation?: string
          id?: string
          last_source_update?: string | null
          needs_review?: boolean
          next_action?: string | null
          normalization_confirmed?: string | null
          occurrence_type?: string | null
          origin?: string
          partner_id?: string | null
          partner_name?: string | null
          product?: string | null
          recurrence?: string | null
          recurring_theme?: string | null
          regulatory_risk?: string | null
          relevant_theme?: string | null
          root_cause?: string | null
          sla_text?: string | null
          solution?: string | null
          subcategory?: string | null
          synthesis?: string | null
          tenant_id?: string
          theme_status?: string | null
          updated_at?: string
          updated_by?: string | null
          validation_note?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "forum_occurrences_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "forum_partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "forum_occurrences_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      forum_partners: {
        Row: {
          chat_keys: string[]
          code_prefix: string | null
          created_at: string
          id: string
          model: string | null
          name: string
          note: string | null
          setup_started_on: string | null
          status: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          chat_keys?: string[]
          code_prefix?: string | null
          created_at?: string
          id?: string
          model?: string | null
          name: string
          note?: string | null
          setup_started_on?: string | null
          status?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          chat_keys?: string[]
          code_prefix?: string | null
          created_at?: string
          id?: string
          model?: string | null
          name?: string
          note?: string | null
          setup_started_on?: string | null
          status?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "forum_partners_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      forum_reports: {
        Row: {
          content: NonNullable<Json>
          created_at: string
          created_by: string | null
          id: string
          period_end: string | null
          period_start: string | null
          stats: NonNullable<Json>
          tenant_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          content?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          id?: string
          period_end?: string | null
          period_start?: string | null
          stats?: NonNullable<Json>
          tenant_id: string
          title: string
        }
        Update: {
          content?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          id?: string
          period_end?: string | null
          period_start?: string | null
          stats?: NonNullable<Json>
          tenant_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "forum_reports_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      forum_runs: {
        Row: {
          candidates: number
          chat_key: string | null
          created_at: string
          day: string
          error: string | null
          evidences: number
          group_name: string | null
          id: string
          last_message_at: string | null
          messages: number
          occurrences_linked: number
          occurrences_new: number
          partner_id: string | null
          status: string
          tenant_id: string
          trigger: string
        }
        ComputedFields: never
        Insert: {
          candidates?: number
          chat_key?: string | null
          created_at?: string
          day: string
          error?: string | null
          evidences?: number
          group_name?: string | null
          id?: string
          last_message_at?: string | null
          messages?: number
          occurrences_linked?: number
          occurrences_new?: number
          partner_id?: string | null
          status?: string
          tenant_id: string
          trigger?: string
        }
        Update: {
          candidates?: number
          chat_key?: string | null
          created_at?: string
          day?: string
          error?: string | null
          evidences?: number
          group_name?: string | null
          id?: string
          last_message_at?: string | null
          messages?: number
          occurrences_linked?: number
          occurrences_new?: number
          partner_id?: string | null
          status?: string
          tenant_id?: string
          trigger?: string
        }
        Relationships: [
          {
            foreignKeyName: "forum_runs_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "forum_partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "forum_runs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      forum_themes: {
        Row: {
          created_at: string
          description: string | null
          id: string
          impact: number | null
          impact_category: string | null
          name: string
          next_step: string | null
          notes: string | null
          owner: string | null
          probability: number | null
          relevance_type: string | null
          source: string | null
          status: string | null
          tenant_id: string
          updated_at: string
          updated_on: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          impact?: number | null
          impact_category?: string | null
          name: string
          next_step?: string | null
          notes?: string | null
          owner?: string | null
          probability?: number | null
          relevance_type?: string | null
          source?: string | null
          status?: string | null
          tenant_id: string
          updated_at?: string
          updated_on?: string | null
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          impact?: number | null
          impact_category?: string | null
          name?: string
          next_step?: string | null
          notes?: string | null
          owner?: string | null
          probability?: number | null
          relevance_type?: string | null
          source?: string | null
          status?: string | null
          tenant_id?: string
          updated_at?: string
          updated_on?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "forum_themes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      gcom_app_settings: {
        Row: {
          setting_key: string
          setting_value: NonNullable<Json>
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          setting_key: string
          setting_value?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          setting_key?: string
          setting_value?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "gcom_app_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      gcom_conversations: {
        Row: {
          assigned_to: string | null
          created_at: string
          id: string
          last_message_at: string | null
          member_id: string | null
          phone: string
          status: string
          updated_at: string
          zapi_chat_id: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          created_at?: string
          id?: string
          last_message_at?: string | null
          member_id?: string | null
          phone: string
          status?: string
          updated_at?: string
          zapi_chat_id?: string | null
        }
        Update: {
          assigned_to?: string | null
          created_at?: string
          id?: string
          last_message_at?: string | null
          member_id?: string | null
          phone?: string
          status?: string
          updated_at?: string
          zapi_chat_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "gcom_conversations_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gcom_conversations_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "gcom_members"
            referencedColumns: ["id"]
          },
        ]
      }
      gcom_members: {
        Row: {
          created_at: string
          id: string
          name: string | null
          phone: string
          profile_picture_url: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name?: string | null
          phone: string
          profile_picture_url?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string | null
          phone?: string
          profile_picture_url?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      gcom_messages: {
        Row: {
          conversation_id: string
          created_at: string
          delivery_status: string | null
          direction: string
          id: string
          message_body: string | null
          message_type: string
          phone: string | null
          sender_name: string | null
          sender_type: string
          zapi_message_id: string | null
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          created_at?: string
          delivery_status?: string | null
          direction: string
          id?: string
          message_body?: string | null
          message_type?: string
          phone?: string | null
          sender_name?: string | null
          sender_type: string
          zapi_message_id?: string | null
        }
        Update: {
          conversation_id?: string
          created_at?: string
          delivery_status?: string | null
          direction?: string
          id?: string
          message_body?: string | null
          message_type?: string
          phone?: string | null
          sender_name?: string | null
          sender_type?: string
          zapi_message_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "gcom_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "gcom_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      group_playbook_items: {
        Row: {
          content: string
          created_at: string
          group_id: string
          id: string
          kind: string
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          group_id: string
          id?: string
          kind: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          content?: string
          created_at?: string
          group_id?: string
          id?: string
          kind?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      group_playbook_state: {
        Row: {
          group_id: string
          last_learned_at: string | null
          last_message_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          group_id: string
          last_learned_at?: string | null
          last_message_at?: string | null
          updated_at?: string
        }
        Update: {
          group_id?: string
          last_learned_at?: string | null
          last_message_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      integration_credentials: {
        Row: {
          client_token: string
          instance_token: string
          integration_id: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_token: string
          instance_token: string
          integration_id: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          client_token?: string
          instance_token?: string
          integration_id?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "integration_credentials_integration_id_fkey"
            columns: ["integration_id"]
            isOneToOne: true
            referencedRelation: "integrations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "integration_credentials_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      integrations: {
        Row: {
          ai_enabled: boolean
          created_at: string
          human_on_device: boolean
          id: string
          instance_id: string | null
          is_central: boolean
          last_error: string | null
          last_qr_at: string | null
          mode: string
          owner_membership_id: string | null
          paused: boolean
          phone: string | null
          provider: string
          status: string
          tenant_id: string
          webhook_secret: string
        }
        ComputedFields: never
        Insert: {
          ai_enabled?: boolean
          created_at?: string
          human_on_device?: boolean
          id?: string
          instance_id?: string | null
          is_central?: boolean
          last_error?: string | null
          last_qr_at?: string | null
          mode?: string
          owner_membership_id?: string | null
          paused?: boolean
          phone?: string | null
          provider?: string
          status?: string
          tenant_id: string
          webhook_secret?: string
        }
        Update: {
          ai_enabled?: boolean
          created_at?: string
          human_on_device?: boolean
          id?: string
          instance_id?: string | null
          is_central?: boolean
          last_error?: string | null
          last_qr_at?: string | null
          mode?: string
          owner_membership_id?: string | null
          paused?: boolean
          phone?: string | null
          provider?: string
          status?: string
          tenant_id?: string
          webhook_secret?: string
        }
        Relationships: [
          {
            foreignKeyName: "integrations_owner_membership_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "integrations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      jobs: {
        Row: {
          attempts: number
          created_at: string
          error: string | null
          exec_key: string
          id: string
          kind: string
          lease_until: string | null
          payload: NonNullable<Json>
          run_at: string
          status: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          error?: string | null
          exec_key: string
          id?: string
          kind: string
          lease_until?: string | null
          payload?: NonNullable<Json>
          run_at: string
          status?: string
          tenant_id: string
        }
        Update: {
          attempts?: number
          created_at?: string
          error?: string | null
          exec_key?: string
          id?: string
          kind?: string
          lease_until?: string | null
          payload?: NonNullable<Json>
          run_at?: string
          status?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "jobs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      knowledge_sources: {
        Row: {
          content: string
          created_at: string
          id: string
          kind: string
          status: string
          tenant_id: string
          title: string
          version: number
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          kind?: string
          status?: string
          tenant_id: string
          title: string
          version?: number
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          kind?: string
          status?: string
          tenant_id?: string
          title?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "knowledge_sources_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      meetings: {
        Row: {
          contact_id: string | null
          created_at: string
          deal_id: string | null
          duration_min: number
          id: string
          owner_name: string | null
          starts_at: string
          status: string
          tenant_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          contact_id?: string | null
          created_at?: string
          deal_id?: string | null
          duration_min?: number
          id?: string
          owner_name?: string | null
          starts_at: string
          status?: string
          tenant_id: string
          title: string
        }
        Update: {
          contact_id?: string | null
          created_at?: string
          deal_id?: string | null
          duration_min?: number
          id?: string
          owner_name?: string | null
          starts_at?: string
          status?: string
          tenant_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "meetings_tenant_id_contact_id_fkey"
            columns: ["tenant_id", "contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "meetings_tenant_id_deal_id_fkey"
            columns: ["tenant_id", "deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "meetings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      memberships: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["tenant_role"]
          status: string
          tenant_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["tenant_role"]
          status?: string
          tenant_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["tenant_role"]
          status?: string
          tenant_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "memberships_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      message_events: {
        Row: {
          created_at: string
          event_key: string
          id: string
          integration_id: string | null
          kind: string
          occurred_at: string | null
          payload: Json | null
          provider_message_id: string | null
          status: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_key: string
          id?: string
          integration_id?: string | null
          kind: string
          occurred_at?: string | null
          payload?: Json | null
          provider_message_id?: string | null
          status?: string | null
          tenant_id: string
        }
        Update: {
          created_at?: string
          event_key?: string
          id?: string
          integration_id?: string | null
          kind?: string
          occurred_at?: string | null
          payload?: Json | null
          provider_message_id?: string | null
          status?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      message_templates: {
        Row: {
          body: string
          category: string
          created_at: string
          cta: string | null
          id: string
          name: string
          preset_key: string | null
          scope: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          category?: string
          created_at?: string
          cta?: string | null
          id?: string
          name: string
          preset_key?: string | null
          scope?: string
          tenant_id: string
        }
        Update: {
          body?: string
          category?: string
          created_at?: string
          cta?: string | null
          id?: string
          name?: string
          preset_key?: string | null
          scope?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_templates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          attachment_path: string | null
          body: string | null
          buttons: Json | null
          conversation_id: string
          created_at: string
          edited_at: string | null
          from_me: boolean
          id: string
          integration_id: string | null
          internal_note: boolean
          original_body: string | null
          provider_message_id: string | null
          sender_lid: string | null
          sender_name: string | null
          sender_phone: string | null
          sent_at: string
          sent_by: string | null
          status: string
          status_rank: number
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          attachment_path?: string | null
          body?: string | null
          buttons?: Json | null
          conversation_id: string
          created_at?: string
          edited_at?: string | null
          from_me?: boolean
          id?: string
          integration_id?: string | null
          internal_note?: boolean
          original_body?: string | null
          provider_message_id?: string | null
          sender_lid?: string | null
          sender_name?: string | null
          sender_phone?: string | null
          sent_at?: string
          sent_by?: string | null
          status?: string
          status_rank?: number
          tenant_id: string
        }
        Update: {
          attachment_path?: string | null
          body?: string | null
          buttons?: Json | null
          conversation_id?: string
          created_at?: string
          edited_at?: string | null
          from_me?: boolean
          id?: string
          integration_id?: string | null
          internal_note?: boolean
          original_body?: string | null
          provider_message_id?: string | null
          sender_lid?: string | null
          sender_name?: string | null
          sender_phone?: string | null
          sent_at?: string
          sent_by?: string | null
          status?: string
          status_rank?: number
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_tenant_id_conversation_id_fkey"
            columns: ["tenant_id", "conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "messages_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      notes: {
        Row: {
          author_id: string | null
          body: string
          company_id: string | null
          contact_id: string | null
          created_at: string
          deal_id: string | null
          id: string
          process_case_id: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          body: string
          company_id?: string | null
          contact_id?: string | null
          created_at?: string
          deal_id?: string | null
          id?: string
          process_case_id?: string | null
          tenant_id: string
        }
        Update: {
          author_id?: string | null
          body?: string
          company_id?: string | null
          contact_id?: string | null
          created_at?: string
          deal_id?: string | null
          id?: string
          process_case_id?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "note_process_case_fk"
            columns: ["tenant_id", "process_case_id"]
            isOneToOne: false
            referencedRelation: "process_cases"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "notes_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notes_tenant_id_contact_id_fkey"
            columns: ["tenant_id", "contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "notes_tenant_id_deal_id_fkey"
            columns: ["tenant_id", "deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "notes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      outbox: {
        Row: {
          action_key: string
          attempts: number
          conversation_id: string | null
          created_at: string
          error: string | null
          id: string
          kind: string
          lease_until: string | null
          payload: NonNullable<Json>
          provider_id: string | null
          run_at: string
          status: string
          target: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          action_key: string
          attempts?: number
          conversation_id?: string | null
          created_at?: string
          error?: string | null
          id?: string
          kind: string
          lease_until?: string | null
          payload?: NonNullable<Json>
          provider_id?: string | null
          run_at?: string
          status?: string
          target: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          action_key?: string
          attempts?: number
          conversation_id?: string | null
          created_at?: string
          error?: string | null
          id?: string
          kind?: string
          lease_until?: string | null
          payload?: NonNullable<Json>
          provider_id?: string | null
          run_at?: string
          status?: string
          target?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "outbox_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      page_events: {
        Row: {
          capacity: number
          id: string
          location: string | null
          page_id: string
          platform: string | null
          requires_approval: boolean
          starts_at: string
          tenant_id: string
          timezone: string
        }
        ComputedFields: never
        Insert: {
          capacity?: number
          id?: string
          location?: string | null
          page_id: string
          platform?: string | null
          requires_approval?: boolean
          starts_at: string
          tenant_id: string
          timezone?: string
        }
        Update: {
          capacity?: number
          id?: string
          location?: string | null
          page_id?: string
          platform?: string | null
          requires_approval?: boolean
          starts_at?: string
          tenant_id?: string
          timezone?: string
        }
        Relationships: [
          {
            foreignKeyName: "page_events_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: true
            referencedRelation: "pages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "page_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      page_versions: {
        Row: {
          content: NonNullable<Json>
          created_at: string
          id: string
          page_id: string
          published_by: string | null
          tenant_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          content: NonNullable<Json>
          created_at?: string
          id?: string
          page_id: string
          published_by?: string | null
          tenant_id: string
          version: number
        }
        Update: {
          content?: NonNullable<Json>
          created_at?: string
          id?: string
          page_id?: string
          published_by?: string | null
          tenant_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "page_versions_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "pages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "page_versions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      pages: {
        Row: {
          created_at: string
          draft: NonNullable<Json>
          id: string
          kind: string
          published_version: number | null
          slug: string
          tenant_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          draft?: NonNullable<Json>
          id?: string
          kind?: string
          published_version?: number | null
          slug: string
          tenant_id: string
          title: string
        }
        Update: {
          created_at?: string
          draft?: NonNullable<Json>
          id?: string
          kind?: string
          published_version?: number | null
          slug?: string
          tenant_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "pages_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      pipelines: {
        Row: {
          created_at: string
          id: string
          is_default: boolean
          name: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_default?: boolean
          name: string
          tenant_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_default?: boolean
          name?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pipelines_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      playbook_runs: {
        Row: {
          cost_estimate: number
          created_at: string
          error: string | null
          id: string
          messages_analyzed: number
          range_end: string | null
          range_start: string | null
          status: string
          suggestions: number
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          cost_estimate?: number
          created_at?: string
          error?: string | null
          id?: string
          messages_analyzed?: number
          range_end?: string | null
          range_start?: string | null
          status?: string
          suggestions?: number
          tenant_id: string
        }
        Update: {
          cost_estimate?: number
          created_at?: string
          error?: string | null
          id?: string
          messages_analyzed?: number
          range_end?: string | null
          range_start?: string | null
          status?: string
          suggestions?: number
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "playbook_runs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      playbook_suggestions: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          dedupe_key: string
          evidence: NonNullable<Json>
          guidance: string
          id: string
          parent_id: string | null
          reason: string | null
          scope: string
          snapshot: Json | null
          status: string
          tenant_id: string
          theme: string | null
          title: string
          triggers: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          dedupe_key: string
          evidence?: NonNullable<Json>
          guidance: string
          id?: string
          parent_id?: string | null
          reason?: string | null
          scope?: string
          snapshot?: Json | null
          status?: string
          tenant_id: string
          theme?: string | null
          title: string
          triggers?: string | null
          version?: number
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          dedupe_key?: string
          evidence?: NonNullable<Json>
          guidance?: string
          id?: string
          parent_id?: string | null
          reason?: string | null
          scope?: string
          snapshot?: Json | null
          status?: string
          tenant_id?: string
          theme?: string | null
          title?: string
          triggers?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "playbook_suggestions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      podcast_episodes: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          location: string | null
          publish_at: string | null
          record_at: string | null
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          location?: string | null
          publish_at?: string | null
          record_at?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          location?: string | null
          publish_at?: string | null
          record_at?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      podcast_guests: {
        Row: {
          confirmed: boolean
          created_at: string
          episode_id: string
          id: string
          name: string
          phone: string | null
          role: string
        }
        ComputedFields: never
        Insert: {
          confirmed?: boolean
          created_at?: string
          episode_id: string
          id?: string
          name: string
          phone?: string | null
          role?: string
        }
        Update: {
          confirmed?: boolean
          created_at?: string
          episode_id?: string
          id?: string
          name?: string
          phone?: string | null
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "podcast_guests_episode_id_fkey"
            columns: ["episode_id"]
            isOneToOne: false
            referencedRelation: "podcast_episodes"
            referencedColumns: ["id"]
          },
        ]
      }
      podcast_reminders: {
        Row: {
          created_at: string
          episode_id: string
          error: string | null
          guest_id: string
          id: string
          kind: string
          message: string
          send_at: string
          sent_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          episode_id: string
          error?: string | null
          guest_id: string
          id?: string
          kind: string
          message: string
          send_at: string
          sent_at?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          episode_id?: string
          error?: string | null
          guest_id?: string
          id?: string
          kind?: string
          message?: string
          send_at?: string
          sent_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "podcast_reminders_episode_id_fkey"
            columns: ["episode_id"]
            isOneToOne: false
            referencedRelation: "podcast_episodes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "podcast_reminders_guest_id_fkey"
            columns: ["guest_id"]
            isOneToOne: false
            referencedRelation: "podcast_guests"
            referencedColumns: ["id"]
          },
        ]
      }
      process_case_links: {
        Row: {
          created_at: string
          created_by: string
          source_id: string
          target_id: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          source_id: string
          target_id: string
          tenant_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          source_id?: string
          target_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "process_case_links_tenant_id_source_id_fkey"
            columns: ["tenant_id", "source_id"]
            isOneToOne: false
            referencedRelation: "process_cases"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "process_case_links_tenant_id_target_id_fkey"
            columns: ["tenant_id", "target_id"]
            isOneToOne: false
            referencedRelation: "process_cases"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      process_cases: {
        Row: {
          company_id: string | null
          contact_id: string | null
          created_at: string
          deal_id: string | null
          definition_id: string
          due_at: string | null
          hubspot_id: string | null
          id: string
          owner_id: string | null
          priority: string
          request_key: string
          stage_key: string
          status: string
          tenant_id: string
          title: string
          updated_at: string
          values: NonNullable<Json>
          version: number
        }
        ComputedFields: never
        Insert: {
          company_id?: string | null
          contact_id?: string | null
          created_at?: string
          deal_id?: string | null
          definition_id: string
          due_at?: string | null
          hubspot_id?: string | null
          id?: string
          owner_id?: string | null
          priority?: string
          request_key: string
          stage_key: string
          status?: string
          tenant_id: string
          title: string
          updated_at?: string
          values?: NonNullable<Json>
          version?: number
        }
        Update: {
          company_id?: string | null
          contact_id?: string | null
          created_at?: string
          deal_id?: string | null
          definition_id?: string
          due_at?: string | null
          hubspot_id?: string | null
          id?: string
          owner_id?: string | null
          priority?: string
          request_key?: string
          stage_key?: string
          status?: string
          tenant_id?: string
          title?: string
          updated_at?: string
          values?: NonNullable<Json>
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "process_cases_tenant_id_company_id_fkey"
            columns: ["tenant_id", "company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "process_cases_tenant_id_contact_id_fkey"
            columns: ["tenant_id", "contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "process_cases_tenant_id_deal_id_fkey"
            columns: ["tenant_id", "deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "process_cases_tenant_id_definition_id_fkey"
            columns: ["tenant_id", "definition_id"]
            isOneToOne: false
            referencedRelation: "process_definitions"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "process_cases_tenant_id_owner_id_fkey"
            columns: ["tenant_id", "owner_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["tenant_id", "user_id"]
          },
        ]
      }
      process_definitions: {
        Row: {
          id: string
          kind: string
          label: string
          stages: NonNullable<Json>
          tenant_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          id?: string
          kind: string
          label: string
          stages: NonNullable<Json>
          tenant_id: string
          version?: number
        }
        Update: {
          id?: string
          kind?: string
          label?: string
          stages?: NonNullable<Json>
          tenant_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "process_definitions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      process_documents: {
        Row: {
          case_id: string
          created_at: string
          created_by: string
          field_id: string | null
          id: string
          mime: string
          name: string
          size: number
          storage_path: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          case_id: string
          created_at?: string
          created_by: string
          field_id?: string | null
          id?: string
          mime: string
          name: string
          size: number
          storage_path: string
          tenant_id: string
        }
        Update: {
          case_id?: string
          created_at?: string
          created_by?: string
          field_id?: string | null
          id?: string
          mime?: string
          name?: string
          size?: number
          storage_path?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "process_documents_tenant_id_case_id_fkey"
            columns: ["tenant_id", "case_id"]
            isOneToOne: false
            referencedRelation: "process_cases"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "process_documents_tenant_id_field_id_fkey"
            columns: ["tenant_id", "field_id"]
            isOneToOne: false
            referencedRelation: "process_fields"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      process_events: {
        Row: {
          actor_id: string
          case_id: string | null
          created_at: string
          data: NonNullable<Json>
          definition_id: string
          description: string
          id: string
          kind: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          case_id?: string | null
          created_at?: string
          data?: NonNullable<Json>
          definition_id: string
          description: string
          id?: string
          kind: string
          tenant_id: string
        }
        Update: {
          actor_id?: string
          case_id?: string | null
          created_at?: string
          data?: NonNullable<Json>
          definition_id?: string
          description?: string
          id?: string
          kind?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "process_events_tenant_id_case_id_fkey"
            columns: ["tenant_id", "case_id"]
            isOneToOne: false
            referencedRelation: "process_cases"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "process_events_tenant_id_definition_id_fkey"
            columns: ["tenant_id", "definition_id"]
            isOneToOne: false
            referencedRelation: "process_definitions"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      process_fields: {
        Row: {
          archived: boolean
          definition_id: string
          id: string
          key: string
          label: string
          options: NonNullable<Json>
          position: number
          required_create: boolean
          required_stages: string[]
          tenant_id: string
          type: string
          validation: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          archived?: boolean
          definition_id: string
          id?: string
          key: string
          label: string
          options?: NonNullable<Json>
          position?: number
          required_create?: boolean
          required_stages?: string[]
          tenant_id: string
          type: string
          validation?: NonNullable<Json>
        }
        Update: {
          archived?: boolean
          definition_id?: string
          id?: string
          key?: string
          label?: string
          options?: NonNullable<Json>
          position?: number
          required_create?: boolean
          required_stages?: string[]
          tenant_id?: string
          type?: string
          validation?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "process_fields_tenant_id_definition_id_fkey"
            columns: ["tenant_id", "definition_id"]
            isOneToOne: false
            referencedRelation: "process_definitions"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      process_grants: {
        Row: {
          can_decide: boolean
          can_edit: boolean
          definition_id: string
          tenant_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          can_decide?: boolean
          can_edit?: boolean
          definition_id: string
          tenant_id: string
          user_id: string
        }
        Update: {
          can_decide?: boolean
          can_edit?: boolean
          definition_id?: string
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "process_grants_tenant_id_definition_id_fkey"
            columns: ["tenant_id", "definition_id"]
            isOneToOne: false
            referencedRelation: "process_definitions"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "process_grants_tenant_id_user_id_fkey"
            columns: ["tenant_id", "user_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["tenant_id", "user_id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string | null
          email: string | null
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          email?: string | null
          id: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          email?: string | null
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      qualification_results: {
        Row: {
          agent_version: number | null
          authority_pts: number
          contact_id: string | null
          conversation_id: string | null
          created_at: string
          disc: string | null
          facts: NonNullable<Json>
          id: string
          meeting_eligible: boolean
          missing: NonNullable<Json>
          problem_pts: number
          profile_pts: number
          tenant_id: string
          timeline_pts: number
          total: number
        }
        ComputedFields: never
        Insert: {
          agent_version?: number | null
          authority_pts?: number
          contact_id?: string | null
          conversation_id?: string | null
          created_at?: string
          disc?: string | null
          facts?: NonNullable<Json>
          id?: string
          meeting_eligible?: boolean
          missing?: NonNullable<Json>
          problem_pts?: number
          profile_pts?: number
          tenant_id: string
          timeline_pts?: number
          total?: number
        }
        Update: {
          agent_version?: number | null
          authority_pts?: number
          contact_id?: string | null
          conversation_id?: string | null
          created_at?: string
          disc?: string | null
          facts?: NonNullable<Json>
          id?: string
          meeting_eligible?: boolean
          missing?: NonNullable<Json>
          problem_pts?: number
          profile_pts?: number
          tenant_id?: string
          timeline_pts?: number
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "qualification_results_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_goals: {
        Row: {
          amount: number
          id: string
          membership_id: string
          metric: string
          quarter: number
          tenant_id: string
          updated_at: string
          updated_by: string | null
          year: number
        }
        ComputedFields: never
        Insert: {
          amount: number
          id?: string
          membership_id: string
          metric: string
          quarter: number
          tenant_id: string
          updated_at?: string
          updated_by?: string | null
          year: number
        }
        Update: {
          amount?: number
          id?: string
          membership_id?: string
          metric?: string
          quarter?: number
          tenant_id?: string
          updated_at?: string
          updated_by?: string | null
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "sales_goals_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_goals_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      sdr_leads: {
        Row: {
          created_at: string
          created_by: string
          id: string
          name: string | null
          notes: string | null
          phone: string
          source: string | null
          tags: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          id?: string
          name?: string | null
          notes?: string | null
          phone: string
          source?: string | null
          tags?: string[]
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          name?: string | null
          notes?: string | null
          phone?: string
          source?: string | null
          tags?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      seasonal_dates: {
        Row: {
          category: string | null
          created_at: string
          day: number
          id: string
          label: string
          month: number
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          created_at?: string
          day: number
          id?: string
          label: string
          month: number
        }
        Update: {
          category?: string | null
          created_at?: string
          day?: number
          id?: string
          label?: string
          month?: number
        }
        Relationships: []
      }
      select_field_options: {
        Row: {
          archived: boolean
          created_at: string
          crm_field_id: string | null
          id: string
          in_forms: boolean
          internal_name: string
          label: string
          position: number
          process_field_id: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          archived?: boolean
          created_at?: string
          crm_field_id?: string | null
          id?: string
          in_forms?: boolean
          internal_name: string
          label: string
          position: number
          process_field_id?: string | null
          tenant_id: string
        }
        Update: {
          archived?: boolean
          created_at?: string
          crm_field_id?: string | null
          id?: string
          in_forms?: boolean
          internal_name?: string
          label?: string
          position?: number
          process_field_id?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "select_field_options_crm_field_id_fkey"
            columns: ["crm_field_id"]
            isOneToOne: false
            referencedRelation: "crm_select_fields"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "select_field_options_process_field_id_fkey"
            columns: ["process_field_id"]
            isOneToOne: false
            referencedRelation: "process_fields"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "select_field_options_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      sequences: {
        Row: {
          active: boolean
          created_at: string
          id: string
          name: string
          preset_key: string | null
          steps: NonNullable<Json>
          tenant_id: string
          trigger: string
          version: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          name: string
          preset_key?: string | null
          steps?: NonNullable<Json>
          tenant_id: string
          trigger: string
          version?: number
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          name?: string
          preset_key?: string | null
          steps?: NonNullable<Json>
          tenant_id?: string
          trigger?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "sequences_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      stages: {
        Row: {
          created_at: string
          id: string
          is_closed: boolean
          is_lost: boolean
          is_won: boolean
          name: string
          pipeline_id: string
          position: number
          probability: number | null
          slug: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_closed?: boolean
          is_lost?: boolean
          is_won?: boolean
          name: string
          pipeline_id: string
          position: number
          probability?: number | null
          slug: string
          tenant_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_closed?: boolean
          is_lost?: boolean
          is_won?: boolean
          name?: string
          pipeline_id?: string
          position?: number
          probability?: number | null
          slug?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stages_tenant_id_pipeline_id_fkey"
            columns: ["tenant_id", "pipeline_id"]
            isOneToOne: false
            referencedRelation: "pipelines"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      strategic_reports: {
        Row: {
          analysis_md: string | null
          created_at: string
          dimensions: NonNullable<Json>
          handle: string | null
          id: string
          platform: string
          profile_url: string
          raw: Json | null
          score: number | null
          suggestions: NonNullable<Json>
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          analysis_md?: string | null
          created_at?: string
          dimensions?: NonNullable<Json>
          handle?: string | null
          id?: string
          platform: string
          profile_url: string
          raw?: Json | null
          score?: number | null
          suggestions?: NonNullable<Json>
          user_id?: string | null
        }
        Update: {
          analysis_md?: string | null
          created_at?: string
          dimensions?: NonNullable<Json>
          handle?: string | null
          id?: string
          platform?: string
          profile_url?: string
          raw?: Json | null
          score?: number | null
          suggestions?: NonNullable<Json>
          user_id?: string | null
        }
        Relationships: []
      }
      tasks: {
        Row: {
          assignee_id: string | null
          contact_id: string | null
          created_at: string
          deal_id: string | null
          done: boolean
          due_at: string | null
          id: string
          process_case_id: string | null
          required_stages: string[]
          tenant_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          assignee_id?: string | null
          contact_id?: string | null
          created_at?: string
          deal_id?: string | null
          done?: boolean
          due_at?: string | null
          id?: string
          process_case_id?: string | null
          required_stages?: string[]
          tenant_id: string
          title: string
        }
        Update: {
          assignee_id?: string | null
          contact_id?: string | null
          created_at?: string
          deal_id?: string | null
          done?: boolean
          due_at?: string | null
          id?: string
          process_case_id?: string | null
          required_stages?: string[]
          tenant_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_process_case_fk"
            columns: ["tenant_id", "process_case_id"]
            isOneToOne: false
            referencedRelation: "process_cases"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "tasks_tenant_id_contact_id_fkey"
            columns: ["tenant_id", "contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "tasks_tenant_id_deal_id_fkey"
            columns: ["tenant_id", "deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "tasks_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenants: {
        Row: {
          ai_budget_monthly: number
          created_at: string
          currency: string
          id: string
          is_demo: boolean
          name: string
          settings: NonNullable<Json>
          site_form_key: string | null
          slug: string
          timezone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ai_budget_monthly?: number
          created_at?: string
          currency?: string
          id?: string
          is_demo?: boolean
          name: string
          settings?: NonNullable<Json>
          site_form_key?: string | null
          slug: string
          timezone?: string
          updated_at?: string
        }
        Update: {
          ai_budget_monthly?: number
          created_at?: string
          currency?: string
          id?: string
          is_demo?: boolean
          name?: string
          settings?: NonNullable<Json>
          site_form_key?: string | null
          slug?: string
          timezone?: string
          updated_at?: string
        }
        Relationships: []
      }
      ticket_links: {
        Row: {
          created_at: string
          id: string
          kind: string
          label: string | null
          ref: string
          tenant_id: string
          ticket_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind: string
          label?: string | null
          ref: string
          tenant_id: string
          ticket_id: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          label?: string | null
          ref?: string
          tenant_id?: string
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ticket_links_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_links_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      ticket_notes: {
        Row: {
          author_id: string | null
          body: string
          created_at: string
          id: string
          tenant_id: string
          ticket_id: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          body: string
          created_at?: string
          id?: string
          tenant_id: string
          ticket_id: string
        }
        Update: {
          author_id?: string | null
          body?: string
          created_at?: string
          id?: string
          tenant_id?: string
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ticket_notes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_notes_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      ticket_replies: {
        Row: {
          author_id: string | null
          body: string
          created_at: string
          destination: string
          detail: string | null
          id: string
          ref: string
          status: string
          tenant_id: string
          ticket_id: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          body: string
          created_at?: string
          destination: string
          detail?: string | null
          id?: string
          ref: string
          status?: string
          tenant_id: string
          ticket_id: string
        }
        Update: {
          author_id?: string | null
          body?: string
          created_at?: string
          destination?: string
          detail?: string | null
          id?: string
          ref?: string
          status?: string
          tenant_id?: string
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ticket_replies_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_replies_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      tickets: {
        Row: {
          contact_id: string
          conversation_id: string | null
          created_at: string
          csat: number | null
          deal_id: string | null
          first_response_at: string | null
          id: string
          owner_name: string | null
          priority: string
          reopen_count: number
          resolution: string | null
          resolved_at: string | null
          sla_due_at: string | null
          status: string
          subject: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          contact_id: string
          conversation_id?: string | null
          created_at?: string
          csat?: number | null
          deal_id?: string | null
          first_response_at?: string | null
          id?: string
          owner_name?: string | null
          priority?: string
          reopen_count?: number
          resolution?: string | null
          resolved_at?: string | null
          sla_due_at?: string | null
          status?: string
          subject: string
          tenant_id: string
        }
        Update: {
          contact_id?: string
          conversation_id?: string | null
          created_at?: string
          csat?: number | null
          deal_id?: string | null
          first_response_at?: string | null
          id?: string
          owner_name?: string | null
          priority?: string
          reopen_count?: number
          resolution?: string | null
          resolved_at?: string | null
          sla_due_at?: string | null
          status?: string
          subject?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tickets_contact_fk"
            columns: ["tenant_id", "contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "tickets_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      track_events: {
        Row: {
          account_id: string | null
          created_at: string
          id: string
          is_bot: boolean
          kind: string
          link_id: string | null
          meta: NonNullable<Json>
          page_id: string | null
          tenant_id: string
          visitor: string | null
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          created_at?: string
          id?: string
          is_bot?: boolean
          kind: string
          link_id?: string | null
          meta?: NonNullable<Json>
          page_id?: string | null
          tenant_id: string
          visitor?: string | null
        }
        Update: {
          account_id?: string | null
          created_at?: string
          id?: string
          is_bot?: boolean
          kind?: string
          link_id?: string | null
          meta?: NonNullable<Json>
          page_id?: string | null
          tenant_id?: string
          visitor?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "track_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tracked_links: {
        Row: {
          account_id: string | null
          created_at: string
          destination: string
          id: string
          page_id: string | null
          revoked: boolean
          tenant_id: string
          token: string
          utm: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          created_at?: string
          destination: string
          id?: string
          page_id?: string | null
          revoked?: boolean
          tenant_id: string
          token?: string
          utm?: NonNullable<Json>
        }
        Update: {
          account_id?: string | null
          created_at?: string
          destination?: string
          id?: string
          page_id?: string | null
          revoked?: boolean
          tenant_id?: string
          token?: string
          utm?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "tracked_links_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      usage_ledger: {
        Row: {
          actual: number | null
          created_at: string
          duration_ms: number | null
          id: string
          model: string | null
          operation: string
          reserved: number
          status: string
          tenant_id: string
          tokens_in: number | null
          tokens_out: number | null
        }
        ComputedFields: never
        Insert: {
          actual?: number | null
          created_at?: string
          duration_ms?: number | null
          id?: string
          model?: string | null
          operation: string
          reserved?: number
          status?: string
          tenant_id: string
          tokens_in?: number | null
          tokens_out?: number | null
        }
        Update: {
          actual?: number | null
          created_at?: string
          duration_ms?: number | null
          id?: string
          model?: string | null
          operation?: string
          reserved?: number
          status?: string
          tenant_id?: string
          tokens_in?: number | null
          tokens_out?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "usage_ledger_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["user_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["user_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["user_role"]
          user_id?: string
        }
        Relationships: []
      }
      webhook_events: {
        Row: {
          created_at: string
          dedupe_key: string
          error: string | null
          id: string
          integration_id: string | null
          payload: NonNullable<Json>
          processed_at: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dedupe_key: string
          error?: string | null
          id?: string
          integration_id?: string | null
          payload: NonNullable<Json>
          processed_at?: string | null
          tenant_id: string
        }
        Update: {
          created_at?: string
          dedupe_key?: string
          error?: string | null
          id?: string
          integration_id?: string | null
          payload?: NonNullable<Json>
          processed_at?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "webhook_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_autopilot: {
        Row: {
          chat_id: string
          created_at: string
          enabled: boolean
          phone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          chat_id: string
          created_at?: string
          enabled?: boolean
          phone: string
          updated_at?: string
        }
        Update: {
          chat_id?: string
          created_at?: string
          enabled?: boolean
          phone?: string
          updated_at?: string
        }
        Relationships: []
      }
      whatsapp_broadcasts: {
        Row: {
          body: string
          created_at: string
          id: string
          kind: string
          last_error: string | null
          media_filename: string | null
          media_type: string | null
          media_url: string | null
          payload: NonNullable<Json>
          recurrence: string
          scheduled_at: string
          sent_count: number
          status: string
          target_group_ids: string[]
          total_count: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          kind?: string
          last_error?: string | null
          media_filename?: string | null
          media_type?: string | null
          media_url?: string | null
          payload?: NonNullable<Json>
          recurrence?: string
          scheduled_at?: string
          sent_count?: number
          status?: string
          target_group_ids?: string[]
          total_count?: number
          updated_at?: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          kind?: string
          last_error?: string | null
          media_filename?: string | null
          media_type?: string | null
          media_url?: string | null
          payload?: NonNullable<Json>
          recurrence?: string
          scheduled_at?: string
          sent_count?: number
          status?: string
          target_group_ids?: string[]
          total_count?: number
          updated_at?: string
        }
        Relationships: []
      }
      whatsapp_button_events: {
        Row: {
          button_id: string | null
          button_text: string | null
          chat_id: string
          clicked_at: string
          created_at: string
          group_id: string | null
          id: string
          message_id: string | null
          phone: string | null
          source_message_id: string | null
        }
        ComputedFields: never
        Insert: {
          button_id?: string | null
          button_text?: string | null
          chat_id: string
          clicked_at?: string
          created_at?: string
          group_id?: string | null
          id?: string
          message_id?: string | null
          phone?: string | null
          source_message_id?: string | null
        }
        Update: {
          button_id?: string | null
          button_text?: string | null
          chat_id?: string
          clicked_at?: string
          created_at?: string
          group_id?: string | null
          id?: string
          message_id?: string | null
          phone?: string | null
          source_message_id?: string | null
        }
        Relationships: []
      }
      whatsapp_contact_aliases: {
        Row: {
          alias: string
          avatar_url: string | null
          created_at: string
          id: string
          lid: string | null
          name_source: string | null
          phone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          alias: string
          avatar_url?: string | null
          created_at?: string
          id?: string
          lid?: string | null
          name_source?: string | null
          phone: string
          updated_at?: string
        }
        Update: {
          alias?: string
          avatar_url?: string | null
          created_at?: string
          id?: string
          lid?: string | null
          name_source?: string | null
          phone?: string
          updated_at?: string
        }
        Relationships: []
      }
      whatsapp_contact_identity: {
        Row: {
          avatar_url: string | null
          awaiting_first_message: boolean
          confidence: number
          created_at: string
          first_seen_at: string
          last_attempt_at: string | null
          last_confirmed_at: string | null
          lid: string | null
          name: string | null
          name_source: string
          phone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          awaiting_first_message?: boolean
          confidence?: number
          created_at?: string
          first_seen_at?: string
          last_attempt_at?: string | null
          last_confirmed_at?: string | null
          lid?: string | null
          name?: string | null
          name_source?: string
          phone: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          awaiting_first_message?: boolean
          confidence?: number
          created_at?: string
          first_seen_at?: string
          last_attempt_at?: string | null
          last_confirmed_at?: string | null
          lid?: string | null
          name?: string | null
          name_source?: string
          phone?: string
          updated_at?: string
        }
        Relationships: []
      }
      whatsapp_events: {
        Row: {
          event_type: string | null
          id: string
          instance_id: string | null
          payload: NonNullable<Json>
          received_at: string
        }
        ComputedFields: never
        Insert: {
          event_type?: string | null
          id?: string
          instance_id?: string | null
          payload: NonNullable<Json>
          received_at?: string
        }
        Update: {
          event_type?: string | null
          id?: string
          instance_id?: string | null
          payload?: NonNullable<Json>
          received_at?: string
        }
        Relationships: []
      }
      whatsapp_group_participants: {
        Row: {
          created_at: string
          group_id: string
          is_admin: boolean
          is_super_admin: boolean
          lid: string | null
          name: string | null
          phone: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          group_id: string
          is_admin?: boolean
          is_super_admin?: boolean
          lid?: string | null
          name?: string | null
          phone: string
        }
        Update: {
          created_at?: string
          group_id?: string
          is_admin?: boolean
          is_super_admin?: boolean
          lid?: string | null
          name?: string | null
          phone?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_group_participants_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_groups"
            referencedColumns: ["group_id"]
          },
        ]
      }
      whatsapp_groups: {
        Row: {
          category: string | null
          community_id: string | null
          created_at: string
          description: string | null
          group_id: string
          instance_is_admin: boolean | null
          is_admin: boolean
          is_announcement: boolean
          last_sync_at: string
          name: string
          owner_phone: string | null
          participants_count: number
          picture_url: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          community_id?: string | null
          created_at?: string
          description?: string | null
          group_id: string
          instance_is_admin?: boolean | null
          is_admin?: boolean
          is_announcement?: boolean
          last_sync_at?: string
          name: string
          owner_phone?: string | null
          participants_count?: number
          picture_url?: string | null
          updated_at?: string
        }
        Update: {
          category?: string | null
          community_id?: string | null
          created_at?: string
          description?: string | null
          group_id?: string
          instance_is_admin?: boolean | null
          is_admin?: boolean
          is_announcement?: boolean
          last_sync_at?: string
          name?: string
          owner_phone?: string | null
          participants_count?: number
          picture_url?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      whatsapp_messages: {
        Row: {
          body: string | null
          chat_id: string
          created_at: string
          delivery_status: string | null
          direction: string
          from_me: boolean | null
          group_id: string | null
          id: string
          is_group: boolean
          media_mime: string | null
          media_url: string | null
          message_id: string | null
          message_type: string | null
          profile_pic_url: string | null
          reaction: string | null
          reply_to_message_id: string | null
          sender_name: string | null
          sender_phone: string | null
          sent_at: string
          sentiment: string | null
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          chat_id: string
          created_at?: string
          delivery_status?: string | null
          direction: string
          from_me?: boolean | null
          group_id?: string | null
          id?: string
          is_group?: boolean
          media_mime?: string | null
          media_url?: string | null
          message_id?: string | null
          message_type?: string | null
          profile_pic_url?: string | null
          reaction?: string | null
          reply_to_message_id?: string | null
          sender_name?: string | null
          sender_phone?: string | null
          sent_at?: string
          sentiment?: string | null
        }
        Update: {
          body?: string | null
          chat_id?: string
          created_at?: string
          delivery_status?: string | null
          direction?: string
          from_me?: boolean | null
          group_id?: string | null
          id?: string
          is_group?: boolean
          media_mime?: string | null
          media_url?: string | null
          message_id?: string | null
          message_type?: string | null
          profile_pic_url?: string | null
          reaction?: string | null
          reply_to_message_id?: string | null
          sender_name?: string | null
          sender_phone?: string | null
          sent_at?: string
          sentiment?: string | null
        }
        Relationships: []
      }
      whatsapp_reactions: {
        Row: {
          created_at: string
          emoji: string
          id: string
          message_id: string
          phone: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          emoji: string
          id?: string
          message_id: string
          phone: string
        }
        Update: {
          created_at?: string
          emoji?: string
          id?: string
          message_id?: string
          phone?: string
        }
        Relationships: []
      }
      workspace_settings: {
        Row: {
          created_at: string
          id: string
          name: string | null
          updated_at: string
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name?: string | null
          updated_at?: string
          whatsapp?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          name?: string | null
          updated_at?: string
          whatsapp?: string | null
        }
        Relationships: []
      }
      zapi_settings: {
        Row: {
          created_at: string
          id: string
          instance_id: string | null
          last_checked_at: string | null
          status: string | null
          updated_at: string
          webhook_url: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          instance_id?: string | null
          last_checked_at?: string | null
          status?: string | null
          updated_at?: string
          webhook_url?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          instance_id?: string | null
          last_checked_at?: string | null
          status?: string | null
          updated_at?: string
          webhook_url?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      can_access_conversation: { Args: { _conv: string }; Returns: boolean }
      can_access_integration: {
        Args: { _integration: string; _tenant: string }
        Returns: boolean
      }
      change_automation_draft: {
        Args: { _delete: boolean; _flow: Json; _tenant: string }
        Returns: Json
      }
      claim_jobs: {
        Args: { _limit: number }
        Returns: {
          attempts: number
          created_at: string
          error: string | null
          exec_key: string
          id: string
          kind: string
          lease_until: string | null
          payload: NonNullable<Json>
          run_at: string
          status: string
          tenant_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "jobs"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      claim_outbox: {
        Args: { _limit: number }
        Returns: {
          action_key: string
          attempts: number
          conversation_id: string | null
          created_at: string
          error: string | null
          id: string
          kind: string
          lease_until: string | null
          payload: NonNullable<Json>
          provider_id: string | null
          run_at: string
          status: string
          target: string
          tenant_id: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "outbox"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      dashboard_deal_metrics: {
        Args: { _company: string; _since: string; _tenant: string }
        Returns: Json
      }
      get_site_privacy: { Args: { _key: string }; Returns: Json }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["user_role"]
          _user_id: string
        }
        Returns: boolean
      }
      has_tenant_role: {
        Args: {
          _roles: Database["public"]["Enums"]["tenant_role"][]
          _tenant: string
        }
        Returns: boolean
      }
      is_seller: { Args: { _tenant: string }; Returns: boolean }
      is_tenant_member: { Args: { _tenant: string }; Returns: boolean }
      merge_hubspot_sync_state: {
        Args: { _patch: Json; _tenant: string }
        Returns: Json
      }
      my_membership: { Args: { _tenant: string }; Returns: string }
      operations_manage: {
        Args: { _action: string; _input: Json; _tenant: string }
        Returns: Json
      }
      process_access: {
        Args: { _definition: string; _mode?: string; _tenant: string }
        Returns: boolean
      }
      process_case_access: {
        Args: { _case: string; _mode?: string; _tenant: string }
        Returns: boolean
      }
      process_command: {
        Args: {
          _action: string
          _definition: string
          _input: Json
          _tenant: string
        }
        Returns: Json
      }
      process_field_active: {
        Args: {
          _field: Omit<
            Database["public"]["Tables"]["process_fields"]["Row"],
            Database["public"]["Tables"]["process_fields"]["ComputedFields"]
          >
          _values: Json
        }
        Returns: boolean
      }
      process_missing: {
        Args: {
          _case: Omit<
            Database["public"]["Tables"]["process_cases"]["Row"],
            Database["public"]["Tables"]["process_cases"]["ComputedFields"]
          >
          _creating?: boolean
          _stage: string
        }
        Returns: string[]
      }
      register_for_event: {
        Args: { _contact: string; _page: string }
        Returns: string
      }
      reserve_access_email: {
        Args: { _email: string; _ip: string }
        Returns: boolean
      }
      save_select_options: {
        Args: { _field: string; _kind: string; _options: Json; _tenant: string }
        Returns: undefined
      }
      save_site_privacy: {
        Args: { _config: Json; _tenant: string }
        Returns: undefined
      }
      sdr_campaign_stats: {
        Args: { _tenant: string }
        Returns: {
          campaign_id: string
          failed: number
          pending: number
          sent: number
          suppressed: number
          total: number
          uncertain: number
        }[]
      }
      seed_process_definitions: {
        Args: { _tenant: string }
        Returns: undefined
      }
      select_option_counts: {
        Args: { _field: string; _kind: string; _tenant: string }
        Returns: {
          internal_name: string
          usage_count: number
        }[]
      }
      support_group_activity: {
        Args: { _tenant: string }
        Returns: {
          chat_key: string
          id: string
          last_received_at: string
          monitored: boolean
          name: string
          tenant_id: string
        }[]
      }
      validate_process_values: {
        Args: { _definition: string; _values: Json }
        Returns: undefined
      }
    }
    Enums: {
      tenant_role: "admin" | "gestor" | "vendedor" | "atendente"
      user_role:
        | "sdr"
        | "vendedor"
        | "gestor"
        | "cliente"
        | "marketing"
        | "admin"
        | "admin_master"
        | "analista"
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
      tenant_role: ["admin", "gestor", "vendedor", "atendente"],
      user_role: [
        "sdr",
        "vendedor",
        "gestor",
        "cliente",
        "marketing",
        "admin",
        "admin_master",
        "analista",
      ],
    },
  },
} as const
