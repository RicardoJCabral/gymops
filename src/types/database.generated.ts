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
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      areas: {
        Row: {
          created_at: string
          description: string | null
          gym_id: string
          id: string
          name: string
          organization_id: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          gym_id: string
          id?: string
          name: string
          organization_id: string
        }
        Update: {
          created_at?: string
          description?: string | null
          gym_id?: string
          id?: string
          name?: string
          organization_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "areas_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gyms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "areas_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      asset_qr_codes: {
        Row: {
          asset_id: string
          created_at: string
          id: string
          is_permanent: boolean
          organization_id: string
          public_token: string | null
          public_token_hash: string
          revoked_at: string | null
          status: Database["public"]["Enums"]["record_status"]
        }
        Insert: {
          asset_id: string
          created_at?: string
          id?: string
          is_permanent?: boolean
          organization_id: string
          public_token?: string | null
          public_token_hash: string
          revoked_at?: string | null
          status?: Database["public"]["Enums"]["record_status"]
        }
        Update: {
          asset_id?: string
          created_at?: string
          id?: string
          is_permanent?: boolean
          organization_id?: string
          public_token?: string | null
          public_token_hash?: string
          revoked_at?: string | null
          status?: Database["public"]["Enums"]["record_status"]
        }
        Relationships: [
          {
            foreignKeyName: "asset_qr_codes_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asset_qr_codes_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      assets: {
        Row: {
          acquisition_date: string | null
          archived_at: string | null
          area_id: string | null
          asset_code: string
          category: string
          created_at: string
          description: string | null
          gym_id: string
          id: string
          manufacturer: string | null
          model: string | null
          name: string
          operational_status: Database["public"]["Enums"]["asset_status"]
          organization_id: string
          serial_number: string | null
          updated_at: string
          warranty_expiration: string | null
        }
        Insert: {
          acquisition_date?: string | null
          archived_at?: string | null
          area_id?: string | null
          asset_code: string
          category: string
          created_at?: string
          description?: string | null
          gym_id: string
          id?: string
          manufacturer?: string | null
          model?: string | null
          name: string
          operational_status?: Database["public"]["Enums"]["asset_status"]
          organization_id: string
          serial_number?: string | null
          updated_at?: string
          warranty_expiration?: string | null
        }
        Update: {
          acquisition_date?: string | null
          archived_at?: string | null
          area_id?: string | null
          asset_code?: string
          category?: string
          created_at?: string
          description?: string | null
          gym_id?: string
          id?: string
          manufacturer?: string | null
          model?: string | null
          name?: string
          operational_status?: Database["public"]["Enums"]["asset_status"]
          organization_id?: string
          serial_number?: string | null
          updated_at?: string
          warranty_expiration?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "assets_area_id_fkey"
            columns: ["area_id"]
            isOneToOne: false
            referencedRelation: "areas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assets_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gyms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assets_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_user_id: string | null
          changes: Json
          created_at: string
          entity_id: string | null
          entity_type: string
          id: string
          organization_id: string
        }
        Insert: {
          action: string
          actor_user_id?: string | null
          changes?: Json
          created_at?: string
          entity_id?: string | null
          entity_type: string
          id?: string
          organization_id: string
        }
        Update: {
          action?: string
          actor_user_id?: string | null
          changes?: Json
          created_at?: string
          entity_id?: string | null
          entity_type?: string
          id?: string
          organization_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      checklist_items: {
        Row: {
          id: string
          input_type: string
          is_required: boolean
          label_key: string
          sort_order: number
          template_id: string
        }
        Insert: {
          id?: string
          input_type?: string
          is_required?: boolean
          label_key: string
          sort_order?: number
          template_id: string
        }
        Update: {
          id?: string
          input_type?: string
          is_required?: boolean
          label_key?: string
          sort_order?: number
          template_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "checklist_items_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "checklist_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      checklist_results: {
        Row: {
          checklist_item_id: string
          completed_at: string
          completed_by: string
          id: string
          organization_id: string
          result_value: Json
          work_order_id: string
        }
        Insert: {
          checklist_item_id: string
          completed_at?: string
          completed_by: string
          id?: string
          organization_id: string
          result_value: Json
          work_order_id: string
        }
        Update: {
          checklist_item_id?: string
          completed_at?: string
          completed_by?: string
          id?: string
          organization_id?: string
          result_value?: Json
          work_order_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "checklist_results_checklist_item_id_fkey"
            columns: ["checklist_item_id"]
            isOneToOne: false
            referencedRelation: "checklist_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checklist_results_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checklist_results_work_order_id_fkey"
            columns: ["work_order_id"]
            isOneToOne: false
            referencedRelation: "work_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      checklist_templates: {
        Row: {
          created_at: string
          description: string | null
          id: string
          name: string
          organization_id: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          name: string
          organization_id: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          organization_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "checklist_templates_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      gyms: {
        Row: {
          address: string | null
          created_at: string
          id: string
          name: string
          organization_id: string
          status: Database["public"]["Enums"]["record_status"]
          timezone: string
        }
        Insert: {
          address?: string | null
          created_at?: string
          id?: string
          name: string
          organization_id: string
          status?: Database["public"]["Enums"]["record_status"]
          timezone?: string
        }
        Update: {
          address?: string | null
          created_at?: string
          id?: string
          name?: string
          organization_id?: string
          status?: Database["public"]["Enums"]["record_status"]
          timezone?: string
        }
        Relationships: [
          {
            foreignKeyName: "gyms_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      membership_gyms: {
        Row: {
          gym_id: string
          id: string
          membership_id: string
        }
        Insert: {
          gym_id: string
          id?: string
          membership_id: string
        }
        Update: {
          gym_id?: string
          id?: string
          membership_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "membership_gyms_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gyms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "membership_gyms_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
        ]
      }
      memberships: {
        Row: {
          id: string
          organization_id: string
          role: Database["public"]["Enums"]["membership_role"]
          status: Database["public"]["Enums"]["record_status"]
          user_id: string
        }
        Insert: {
          id?: string
          organization_id: string
          role: Database["public"]["Enums"]["membership_role"]
          status?: Database["public"]["Enums"]["record_status"]
          user_id: string
        }
        Update: {
          id?: string
          organization_id?: string
          role?: Database["public"]["Enums"]["membership_role"]
          status?: Database["public"]["Enums"]["record_status"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "memberships_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          created_at: string
          default_language: string
          id: string
          name: string
          slug: string
          status: Database["public"]["Enums"]["record_status"]
          timezone: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          default_language?: string
          id?: string
          name: string
          slug: string
          status?: Database["public"]["Enums"]["record_status"]
          timezone?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          default_language?: string
          id?: string
          name?: string
          slug?: string
          status?: Database["public"]["Enums"]["record_status"]
          timezone?: string
          updated_at?: string
        }
        Relationships: []
      }
      preventive_maintenance_plans: {
        Row: {
          asset_id: string
          checklist_template_id: string | null
          created_at: string
          description: string | null
          ends_at: string
          generate_days_before: number
          id: string
          is_active: boolean
          last_generated_at: string | null
          name: string
          next_due_at: string
          organization_id: string
          recurrence_type: Database["public"]["Enums"]["pm_recurrence"]
          starts_at: string
        }
        Insert: {
          asset_id: string
          checklist_template_id?: string | null
          created_at?: string
          description?: string | null
          ends_at: string
          generate_days_before?: number
          id?: string
          is_active?: boolean
          last_generated_at?: string | null
          name: string
          next_due_at: string
          organization_id: string
          recurrence_type: Database["public"]["Enums"]["pm_recurrence"]
          starts_at: string
        }
        Update: {
          asset_id?: string
          checklist_template_id?: string | null
          created_at?: string
          description?: string | null
          ends_at?: string
          generate_days_before?: number
          id?: string
          is_active?: boolean
          last_generated_at?: string | null
          name?: string
          next_due_at?: string
          organization_id?: string
          recurrence_type?: Database["public"]["Enums"]["pm_recurrence"]
          starts_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "preventive_maintenance_plans_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "preventive_maintenance_plans_checklist_template_id_fkey"
            columns: ["checklist_template_id"]
            isOneToOne: false
            referencedRelation: "checklist_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "preventive_maintenance_plans_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          job_title: string | null
          phone: string | null
          phone_country_code: string | null
          preferred_language: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
          job_title?: string | null
          phone?: string | null
          phone_country_code?: string | null
          preferred_language?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          job_title?: string | null
          phone?: string | null
          phone_country_code?: string | null
          preferred_language?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      work_order_assignments: {
        Row: {
          assigned_at: string
          assigned_by: string
          id: string
          organization_id: string
          user_id: string
          work_order_id: string
        }
        Insert: {
          assigned_at?: string
          assigned_by: string
          id?: string
          organization_id: string
          user_id: string
          work_order_id: string
        }
        Update: {
          assigned_at?: string
          assigned_by?: string
          id?: string
          organization_id?: string
          user_id?: string
          work_order_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_order_assignments_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_order_assignments_work_order_id_fkey"
            columns: ["work_order_id"]
            isOneToOne: false
            referencedRelation: "work_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      work_orders: {
        Row: {
          asset_id: string
          checklist_template_id: string | null
          completed_at: string | null
          created_at: string
          created_by: string
          description: string
          due_at: string | null
          gym_id: string
          held_at: string | null
          hold_reason: string | null
          id: string
          organization_id: string
          planned_start_at: string | null
          preventive_plan_id: string | null
          priority: Database["public"]["Enums"]["request_priority"]
          resolution_notes: string | null
          resumed_at: string | null
          started_at: string | null
          status: Database["public"]["Enums"]["work_order_status"]
          title: string
          updated_at: string
          work_order_number: string
          work_request_id: string | null
        }
        Insert: {
          asset_id: string
          checklist_template_id?: string | null
          completed_at?: string | null
          created_at?: string
          created_by: string
          description: string
          due_at?: string | null
          gym_id: string
          held_at?: string | null
          hold_reason?: string | null
          id?: string
          organization_id: string
          planned_start_at?: string | null
          preventive_plan_id?: string | null
          priority?: Database["public"]["Enums"]["request_priority"]
          resolution_notes?: string | null
          resumed_at?: string | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["work_order_status"]
          title: string
          updated_at?: string
          work_order_number: string
          work_request_id?: string | null
        }
        Update: {
          asset_id?: string
          checklist_template_id?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string
          description?: string
          due_at?: string | null
          gym_id?: string
          held_at?: string | null
          hold_reason?: string | null
          id?: string
          organization_id?: string
          planned_start_at?: string | null
          preventive_plan_id?: string | null
          priority?: Database["public"]["Enums"]["request_priority"]
          resolution_notes?: string | null
          resumed_at?: string | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["work_order_status"]
          title?: string
          updated_at?: string
          work_order_number?: string
          work_request_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "work_orders_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_orders_checklist_template_id_fkey"
            columns: ["checklist_template_id"]
            isOneToOne: false
            referencedRelation: "checklist_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_orders_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gyms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_orders_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_orders_preventive_plan_id_fkey"
            columns: ["preventive_plan_id"]
            isOneToOne: false
            referencedRelation: "preventive_maintenance_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_orders_work_request_id_fkey"
            columns: ["work_request_id"]
            isOneToOne: false
            referencedRelation: "work_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      work_requests: {
        Row: {
          asset_id: string | null
          category: Database["public"]["Enums"]["request_category"]
          created_at: string
          description: string
          gym_id: string
          id: string
          organization_id: string
          priority: Database["public"]["Enums"]["request_priority"]
          rejection_reason: string | null
          request_number: string
          requester_email: string | null
          requester_name: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          source: string
          status: Database["public"]["Enums"]["request_status"]
        }
        Insert: {
          asset_id?: string | null
          category: Database["public"]["Enums"]["request_category"]
          created_at?: string
          description: string
          gym_id: string
          id?: string
          organization_id: string
          priority?: Database["public"]["Enums"]["request_priority"]
          rejection_reason?: string | null
          request_number: string
          requester_email?: string | null
          requester_name?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          source?: string
          status?: Database["public"]["Enums"]["request_status"]
        }
        Update: {
          asset_id?: string | null
          category?: Database["public"]["Enums"]["request_category"]
          created_at?: string
          description?: string
          gym_id?: string
          id?: string
          organization_id?: string
          priority?: Database["public"]["Enums"]["request_priority"]
          rejection_reason?: string | null
          request_number?: string
          requester_email?: string | null
          requester_name?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          source?: string
          status?: Database["public"]["Enums"]["request_status"]
        }
        Relationships: [
          {
            foreignKeyName: "work_requests_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_requests_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gyms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_requests_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      adopt_new_permanent_qr_for_legacy_asset: {
        Args: { target_asset_id: string }
        Returns: string
      }
      assign_work_order_technician: {
        Args: { target_user: string; target_work_order: string }
        Returns: undefined
      }
      audit_temporary_password_set: {
        Args: { target_membership: string }
        Returns: undefined
      }
      can_access_gym: { Args: { gym: string; org: string }; Returns: boolean }
      can_administer_membership: {
        Args: { target_membership: string }
        Returns: boolean
      }
      can_invite_organization_user: {
        Args: { target_organization: string }
        Returns: boolean
      }
      complete_checklist_item: {
        Args: { target_item: string; target_work_order: string; value: Json }
        Returns: undefined
      }
      complete_organization_invitation: {
        Args: {
          invited_email: string
          invited_full_name: string
          invited_role: Database["public"]["Enums"]["membership_role"]
          invited_user: string
          target_organization: string
        }
        Returns: string
      }
      complete_organization_onboarding: {
        Args: {
          gym_name: string
          organization_language?: string
          organization_name: string
          organization_timezone?: string
        }
        Returns: Json
      }
      create_pm_plan:
        | {
            Args: {
              first_due: string
              plan_description: string
              plan_name: string
              recurrence: Database["public"]["Enums"]["pm_recurrence"]
              target_asset: string
            }
            Returns: string
          }
        | {
            Args: {
              first_due: string
              plan_description: string
              plan_end: string
              plan_name: string
              recurrence: Database["public"]["Enums"]["pm_recurrence"]
              target_asset: string
            }
            Returns: string
          }
        | {
            Args: {
              days_before?: number
              first_due: string
              plan_description: string
              plan_end: string
              plan_name: string
              recurrence: Database["public"]["Enums"]["pm_recurrence"]
              target_asset: string
            }
            Returns: string
          }
      create_work_order_from_request: {
        Args: {
          order_description: string
          order_priority?: Database["public"]["Enums"]["request_priority"]
          order_title: string
          target_request_id: string
        }
        Returns: string
      }
      ensure_asset_qr: { Args: { target_asset_id: string }; Returns: string }
      generate_due_pm_work_orders: { Args: never; Returns: number }
      get_asset_maintenance_history: {
        Args: { target_asset: string }
        Returns: {
          completed_at: string
          created_at: string
          preventive: boolean
          priority: Database["public"]["Enums"]["request_priority"]
          resolution_notes: string
          started_at: string
          status: Database["public"]["Enums"]["work_order_status"]
          technicians: string[]
          title: string
          work_order_id: string
          work_order_number: string
        }[]
      }
      get_assignable_technicians: {
        Args: { target_organization: string }
        Returns: {
          email: string
          full_name: string
          user_id: string
        }[]
      }
      get_gym_permanent_qrs: {
        Args: { target_gym: string }
        Returns: {
          asset_code: string
          asset_id: string
          asset_name: string
          public_token: string
        }[]
      }
      get_membership_user_for_admin: {
        Args: { target_membership: string }
        Returns: {
          email: string
          role: Database["public"]["Enums"]["membership_role"]
          status: Database["public"]["Enums"]["record_status"]
          user_id: string
        }[]
      }
      get_my_active_membership: {
        Args: never
        Returns: {
          membership_id: string
          organization_id: string
          role: Database["public"]["Enums"]["membership_role"]
          status: Database["public"]["Enums"]["record_status"]
        }[]
      }
      get_my_profile: {
        Args: never
        Returns: {
          email: string
          full_name: string
          id: string
          organization_name: string
          phone: string
          phone_country_code: string
          preferred_language: string
          role: Database["public"]["Enums"]["membership_role"]
          status: Database["public"]["Enums"]["record_status"]
        }[]
      }
      get_my_technician_work_focus: {
        Args: never
        Returns: {
          asset_name: string
          bucket: string
          completed_at: string
          due_at: string
          gym_name: string
          planned_start_at: string
          priority: Database["public"]["Enums"]["request_priority"]
          status: Database["public"]["Enums"]["work_order_status"]
          title: string
          work_order_id: string
          work_order_number: string
        }[]
      }
      get_or_create_permanent_asset_qr: {
        Args: { target_asset_id: string }
        Returns: {
          created_now: boolean
          public_token: string
          reprintable: boolean
        }[]
      }
      get_permanent_asset_qr_state: {
        Args: { target_asset_id: string }
        Returns: {
          legacy_valid: boolean
          public_token: string
          reprintable: boolean
          status: string
        }[]
      }
      get_work_order_checklist: {
        Args: { target_work_order: string }
        Returns: {
          input_type: string
          is_required: boolean
          item_id: string
          label: string
          result_value: Json
          sort_order: number
        }[]
      }
      has_org_role: {
        Args: {
          allowed_roles: Database["public"]["Enums"]["membership_role"][]
          org: string
        }
        Returns: boolean
      }
      is_org_member: { Args: { org: string }; Returns: boolean }
      is_work_order_assignee: {
        Args: { target_work_order: string }
        Returns: boolean
      }
      list_organization_members: {
        Args: never
        Returns: {
          email: string
          full_name: string
          membership_id: string
          organization_id: string
          role: Database["public"]["Enums"]["membership_role"]
          status: Database["public"]["Enums"]["record_status"]
          user_id: string
        }[]
      }
      next_asset_code: { Args: never; Returns: string }
      next_pm_due: {
        Args: {
          from_date: string
          recurrence: Database["public"]["Enums"]["pm_recurrence"]
        }
        Returns: string
      }
      rotate_asset_qr: { Args: { target_asset_id: string }; Returns: string }
      run_preventive_scheduler: { Args: never; Returns: number }
      submit_public_maintenance_request: {
        Args: {
          public_token: string
          request_category: Database["public"]["Enums"]["request_category"]
          request_description: string
          requester_email?: string
          requester_name?: string
        }
        Returns: string
      }
      submit_public_maintenance_request_v2: {
        Args: {
          public_token: string
          request_category: Database["public"]["Enums"]["request_category"]
          request_description: string
          request_priority: Database["public"]["Enums"]["request_priority"]
          requester_email?: string
          requester_name?: string
        }
        Returns: string
      }
      transition_work_order: {
        Args: {
          notes?: string
          target_status: Database["public"]["Enums"]["work_order_status"]
          target_work_order: string
        }
        Returns: undefined
      }
      unassign_work_order_technician: {
        Args: { target_user: string; target_work_order: string }
        Returns: undefined
      }
      update_my_language: { Args: { new_language: string }; Returns: undefined }
      update_my_profile: {
        Args: {
          new_full_name: string
          new_international_phone: string
          new_phone_country_code: string
        }
        Returns: undefined
      }
      update_organization_member: {
        Args: {
          new_role: Database["public"]["Enums"]["membership_role"]
          new_status: Database["public"]["Enums"]["record_status"]
          target_membership: string
        }
        Returns: undefined
      }
      update_organization_user_profile: {
        Args: {
          new_full_name: string
          new_role: Database["public"]["Enums"]["membership_role"]
          new_status: Database["public"]["Enums"]["record_status"]
          target_membership: string
        }
        Returns: {
          email: string
          full_name: string
          role: Database["public"]["Enums"]["membership_role"]
          status: Database["public"]["Enums"]["record_status"]
          user_id: string
        }[]
      }
      validate_public_qr: { Args: { public_token: string }; Returns: boolean }
    }
    Enums: {
      asset_status:
        | "operational"
        | "faulty"
        | "under_maintenance"
        | "out_of_service"
        | "retired"
      membership_role:
        | "organization_admin"
        | "maintenance_manager"
        | "gym_manager"
        | "technician"
        | "staff"
        | "viewer"
      pm_recurrence:
        | "daily"
        | "weekly"
        | "monthly"
        | "quarterly"
        | "semiannual"
        | "yearly"
      record_status: "active" | "inactive"
      request_category:
        | "mechanical"
        | "electrical"
        | "electronic"
        | "safety"
        | "cleaning"
        | "facility"
        | "other"
      request_priority: "low" | "normal" | "high" | "urgent"
      request_status:
        | "new"
        | "under_review"
        | "approved"
        | "rejected"
        | "converted_to_work_order"
        | "closed"
      work_order_status:
        | "open"
        | "assigned"
        | "in_progress"
        | "on_hold"
        | "completed"
        | "cancelled"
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      asset_status: [
        "operational",
        "faulty",
        "under_maintenance",
        "out_of_service",
        "retired",
      ],
      membership_role: [
        "organization_admin",
        "maintenance_manager",
        "gym_manager",
        "technician",
        "staff",
        "viewer",
      ],
      pm_recurrence: [
        "daily",
        "weekly",
        "monthly",
        "quarterly",
        "semiannual",
        "yearly",
      ],
      record_status: ["active", "inactive"],
      request_category: [
        "mechanical",
        "electrical",
        "electronic",
        "safety",
        "cleaning",
        "facility",
        "other",
      ],
      request_priority: ["low", "normal", "high", "urgent"],
      request_status: [
        "new",
        "under_review",
        "approved",
        "rejected",
        "converted_to_work_order",
        "closed",
      ],
      work_order_status: [
        "open",
        "assigned",
        "in_progress",
        "on_hold",
        "completed",
        "cancelled",
      ],
    },
  },
} as const
