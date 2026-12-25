import { supabase, isSupabaseConfigured } from '../lib/supabase.js';
import { ENTITY_IMPORT_SCHEMAS } from '../utils/bulkImportHelpers.js';

export async function fetchCustomFieldDefinitions(entityType = null) {
  if (!isSupabaseConfigured || !supabase) {
    return [];
  }
  try {
    let query = supabase
      .from('custom_field_definitions')
      .select('*')
      .order('created_at', { ascending: true });

    if (entityType) {
      query = query.eq('entity_type', entityType);
    }

    const { data, error } = await query;
    if (error) return [];
    return data || [];
  } catch {
    return [];
  }
}

export async function registerCustomFieldDefinitions(entityType, fields = []) {
  if (!isSupabaseConfigured || !supabase || !fields?.length) {
    return { success: true, created: 0 };
  }

  const rows = fields.map((f) => ({
    entity_type: entityType,
    field_key: f.field_key,
    field_label: f.field_label || f.field_key,
    field_type: f.field_type || 'text',
    show_on_website: f.show_on_website !== false,
    updated_at: new Date().toISOString()
  }));

  try {
    const { error } = await supabase
      .from('custom_field_definitions')
      .upsert(rows, { onConflict: 'entity_type,field_key' });

    if (error) return { success: false, error: error.message };
    return { success: true, created: rows.length };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function executeBulkImport({ entityType, validRows = [], newFieldsToRegister = [] }) {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Supabase connection is not configured.' };
  }
  const schema = ENTITY_IMPORT_SCHEMAS[entityType];
  if (!schema) {
    return { success: false, error: `Unsupported import entity: ${entityType}` };
  }
  if (!validRows.length) {
    return { success: false, error: 'No valid rows to import.' };
  }

  try {
    if (newFieldsToRegister.length > 0) {
      const regRes = await registerCustomFieldDefinitions(entityType, newFieldsToRegister);
      if (!regRes.success) {
        return {
          success: false,
          error: `Could not register new custom fields: ${regRes.error}`
        };
      }
    }

    const CHUNK_SIZE = 50;
    let importedCount = 0;
    const nowIso = new Date().toISOString();

    for (let i = 0; i < validRows.length; i += CHUNK_SIZE) {
      const chunk = validRows.slice(i, i + CHUNK_SIZE).map((r) => ({
        ...r,
        updated_at: nowIso
      }));

      const { error } = await supabase
        .from(entityType)
        .upsert(chunk, { onConflict: schema.conflictKey });

      if (error) {
        return {
          success: false,
          importedCount,
          error: error.message
        };
      }
      importedCount += chunk.length;
    }

    return {
      success: true,
      importedCount,
      createdFieldsCount: newFieldsToRegister.length
    };
  } catch (err) {
    return { success: false, error: err.message };
  }
}
