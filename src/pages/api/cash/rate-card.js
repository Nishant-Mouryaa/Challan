import { apiError, requireObject, withMisWorkspace } from '../../../lib/misApi';

export default withMisWorkspace(
  ['GET', 'PUT'],
  async (req, res, { workspaceId, supabase }) => {
    if (req.method === 'GET') {
      const { data, error } = await supabase
        .from('cash_booking_rate_cards')
        .select('card, updated_at')
        .eq('workspace_id', workspaceId)
        .maybeSingle();

      if (error) throw error;

      return res.status(200).json({
        card: data?.card || null,
        updatedAt: data?.updated_at || null,
      });
    }

    const body = requireObject(req.body);
    const card = requireObject(body.card);

    if (!card.rates || typeof card.rates !== 'object' || Array.isArray(card.rates)) {
      throw apiError(400, 'The rate card is missing its rate table.');
    }

    const { data, error } = await supabase
      .from('cash_booking_rate_cards')
      .upsert(
        {
          workspace_id: workspaceId,
          card,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'workspace_id' }
      )
      .select('card, updated_at')
      .single();

    if (error) throw error;

    return res.status(200).json({
      card: data.card,
      updatedAt: data.updated_at,
    });
  }
);

export const config = { api: { bodyParser: { sizeLimit: '64kb' } } };
