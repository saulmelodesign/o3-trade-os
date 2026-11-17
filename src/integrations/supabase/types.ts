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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      abm_accounts: {
        Row: {
          cluster: string | null
          company_id: string | null
          created_at: string
          id: string
          phase: string | null
          primary_contact_id: string | null
          tenant_id: string
          wave: number | null
        }
        Insert: {
          cluster?: string | null
          company_id?: string | null
          created_at?: string
          id?: string
          phase?: string | null
          primary_contact_id?: string | null
          tenant_id: string
          wave?: number | null
        }
        Update: {
          cluster?: string | null
          company_id?: string | null
          created_at?: string
          id?: string
          phase?: string | null
          primary_contact_id?: string | null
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
          default_responses: Json
          id: string
          instructions: string
          name: string
          objective: string | null
          rules: Json
          status: string
          tone: string | null
          updated_at: string
        }
        Insert: {
          analyst_can_edit?: boolean
          authorized_for_analysts?: boolean
          community_id?: string | null
          context_scope?: string
          created_at?: string
          created_by?: string | null
          default_responses?: Json
          id?: string
          instructions: string
          name: string
          objective?: string | null
          rules?: Json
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
          default_responses?: Json
          id?: string
          instructions?: string
          name?: string
          objective?: string | null
          rules?: Json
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
      app_logs: {
        Row: {
          created_at: string
          id: string
          level: string
          message: string | null
          meta: Json
          scope: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          level?: string
          message?: string | null
          meta?: Json
          scope?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          level?: string
          message?: string | null
          meta?: Json
          scope?: string | null
        }
        Relationships: []
      }
      baas_calculator_runs: {
        Row: {
          created_at: string
          id: string
          inputs: Json
          name: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          inputs: Json
          name?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          inputs?: Json
          name?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      carrosseis: {
        Row: {
          audience: string | null
          caption: string | null
          checklist: Json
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
          slides: Json
          sources: Json
          status: string
          thesis: string | null
          title: string
          tone: string | null
          updated_at: string
          user_id: string
          visual_style: string | null
        }
        Insert: {
          audience?: string | null
          caption?: string | null
          checklist?: Json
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
          slides?: Json
          sources?: Json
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
          checklist?: Json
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
          slides?: Json
          sources?: Json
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
      community_member_profile: {
        Row: {
          birthday: string | null
          created_at: string
          display_name: string | null
          notes: string | null
          phone: string
          updated_at: string
        }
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
      community_welcome: {
        Row: {
          enabled: boolean
          group_id: string
          template: string
          updated_at: string
        }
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
          created_at: string
          currency: string
          description: string | null
          domain: string | null
          employees: number | null
          id: string
          name: string
          segment: string | null
          tenant_id: string
          updated_at: string
        }
        Insert: {
          annual_revenue?: number | null
          created_at?: string
          currency?: string
          description?: string | null
          domain?: string | null
          employees?: number | null
          id?: string
          name: string
          segment?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          annual_revenue?: number | null
          created_at?: string
          currency?: string
          description?: string | null
          domain?: string | null
          employees?: number | null
          id?: string
          name?: string
          segment?: string | null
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
      contacts: {
        Row: {
          company_id: string | null
          created_at: string
          id: string
          lifecycle: string
          name: string
          owner_id: string | null
          role: string | null
          score: number
          source_first: string | null
          source_last: string | null
          status: string
          tenant_id: string
          updated_at: string
        }
        Insert: {
          company_id?: string | null
          created_at?: string
          id?: string
          lifecycle?: string
          name: string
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
          company_id?: string | null
          created_at?: string
          id?: string
          lifecycle?: string
          name?: string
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
      deal_contacts: {
        Row: {
          buying_role: string | null
          contact_id: string
          deal_id: string
          is_primary: boolean
          tenant_id: string
        }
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
      deals: {
        Row: {
          amount: number
          company_id: string | null
          created_at: string
          currency: string
          expected_close_at: string | null
          id: string
          next_step: string | null
          next_step_due_at: string | null
          owner_id: string | null
          owner_name: string | null
          pipeline_id: string
          primary_contact_id: string | null
          stage_id: string
          summary: string | null
          tenant_id: string
          title: string
          updated_at: string
          version: number
        }
        Insert: {
          amount?: number
          company_id?: string | null
          created_at?: string
          currency?: string
          expected_close_at?: string | null
          id?: string
          next_step?: string | null
          next_step_due_at?: string | null
          owner_id?: string | null
          owner_name?: string | null
          pipeline_id: string
          primary_contact_id?: string | null
          stage_id: string
          summary?: string | null
          tenant_id: string
          title: string
          updated_at?: string
          version?: number
        }
        Update: {
          amount?: number
          company_id?: string | null
          created_at?: string
          currency?: string
          expected_close_at?: string | null
          id?: string
          next_step?: string | null
          next_step_due_at?: string | null
          owner_id?: string | null
          owner_name?: string | null
          pipeline_id?: string
          primary_contact_id?: string | null
          stage_id?: string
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
      gcom_app_settings: {
        Row: {
          setting_key: string
          setting_value: Json
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          setting_key: string
          setting_value?: Json
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          setting_key?: string
          setting_value?: Json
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
      notes: {
        Row: {
          author_id: string | null
          body: string
          contact_id: string | null
          created_at: string
          deal_id: string | null
          id: string
          tenant_id: string
        }
        Insert: {
          author_id?: string | null
          body: string
          contact_id?: string | null
          created_at?: string
          deal_id?: string | null
          id?: string
          tenant_id: string
        }
        Update: {
          author_id?: string | null
          body?: string
          contact_id?: string | null
          created_at?: string
          deal_id?: string | null
          id?: string
          tenant_id?: string
        }
        Relationships: [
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
      pipelines: {
        Row: {
          created_at: string
          id: string
          is_default: boolean
          name: string
          tenant_id: string
        }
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
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string | null
          email: string | null
          id: string
          updated_at: string
        }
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
          slug: string
          tenant_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_closed?: boolean
          is_lost?: boolean
          is_won?: boolean
          name: string
          pipeline_id: string
          position: number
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
          dimensions: Json
          handle: string | null
          id: string
          platform: string
          profile_url: string
          raw: Json | null
          score: number | null
          suggestions: Json
          user_id: string | null
        }
        Insert: {
          analysis_md?: string | null
          created_at?: string
          dimensions?: Json
          handle?: string | null
          id?: string
          platform: string
          profile_url: string
          raw?: Json | null
          score?: number | null
          suggestions?: Json
          user_id?: string | null
        }
        Update: {
          analysis_md?: string | null
          created_at?: string
          dimensions?: Json
          handle?: string | null
          id?: string
          platform?: string
          profile_url?: string
          raw?: Json | null
          score?: number | null
          suggestions?: Json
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
          tenant_id: string
          title: string
        }
        Insert: {
          assignee_id?: string | null
          contact_id?: string | null
          created_at?: string
          deal_id?: string | null
          done?: boolean
          due_at?: string | null
          id?: string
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
          tenant_id?: string
          title?: string
        }
        Relationships: [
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
          created_at: string
          currency: string
          id: string
          is_demo: boolean
          name: string
          slug: string
          timezone: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          currency?: string
          id?: string
          is_demo?: boolean
          name: string
          slug: string
          timezone?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          currency?: string
          id?: string
          is_demo?: boolean
          name?: string
          slug?: string
          timezone?: string
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["user_role"]
          user_id: string
        }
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
      whatsapp_autopilot: {
        Row: {
          chat_id: string
          created_at: string
          enabled: boolean
          phone: string
          updated_at: string
        }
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
          payload: Json
          recurrence: string
          scheduled_at: string
          sent_count: number
          status: string
          target_group_ids: string[]
          total_count: number
          updated_at: string
        }
        Insert: {
          body: string
          created_at?: string
          id?: string
          kind?: string
          last_error?: string | null
          media_filename?: string | null
          media_type?: string | null
          media_url?: string | null
          payload?: Json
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
          payload?: Json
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
          payload: Json
          received_at: string
        }
        Insert: {
          event_type?: string | null
          id?: string
          instance_id?: string | null
          payload: Json
          received_at?: string
        }
        Update: {
          event_type?: string | null
          id?: string
          instance_id?: string | null
          payload?: Json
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
      is_tenant_member: { Args: { _tenant: string }; Returns: boolean }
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
