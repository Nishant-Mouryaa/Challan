import {
  apiError,
  queryString,
  requireObject,
  withMisWorkspace,
} from '../../lib/misApi';
import { INTERNATIONAL_EXPORTER_PROFILE_FIELDS } from '../../data/internationalExporterProfile.mjs';

const FIELD_MAX_LENGTH = 160;

function cleanProfile(value) {
  const body = requireObject(value);

  return Object.fromEntries(
    INTERNATIONAL_EXPORTER_PROFILE_FIELDS.map(([field, , max]) => {
      const limit = max || FIELD_MAX_LENGTH;
      const fieldValue = body[field] ?? '';

      if (typeof fieldValue !== 'string') {
        throw apiError(400, `${field} must be text.`);
      }

      const normalized =
        field === 'declaration'
          ? fieldValue.normalize('NFKC').replace(/\r\n/g, '\n').trim()
          : fieldValue.normalize('NFKC').trim();

      if (normalized.length > limit) {
        throw apiError(400, `${field} must not exceed ${limit} characters.`);
      }

      return [field, normalized];
    })
  );
}

export default withMisWorkspace(
  ['GET', 'PUT'],
  async (req, res, { workspaceId, supabase }) => {
    const senderId = queryString(req.query.senderId, 'Sender ID');

    if (!senderId || senderId.length > 100) {
      throw apiError(400, 'A valid sender ID is required.');
    }

    if (req.method === 'GET') {
      const { data, error } = await supabase
        .from('international_exporter_profiles')
        .select('profile, updated_at')
        .eq('workspace_id', workspaceId)
        .eq('sender_id', senderId)
        .maybeSingle();

      if (error) throw error;

      return res.status(200).json({
        profile: data?.profile || null,
        updatedAt: data?.updated_at || null,
      });
    }

    const profile = cleanProfile(req.body?.profile);
    const { data, error } = await supabase
      .from('international_exporter_profiles')
      .upsert(
        {
          workspace_id: workspaceId,
          sender_id: senderId,
          profile,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'workspace_id,sender_id' }
      )
      .select('profile, updated_at')
      .single();

    if (error) throw error;

    return res.status(200).json({
      profile: data.profile,
      updatedAt: data.updated_at,
    });
  }
);

export const config = { api: { bodyParser: { sizeLimit: '32kb' } } };
