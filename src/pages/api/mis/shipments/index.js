import {
  apiError,
  containsPattern,
  optionalDate,
  positiveInteger,
  queryString,
  requireObject,
  requireUuid,
  withMisWorkspace,
} from '../../../../lib/misApi';
import MIS_EXPORT_COLUMNS from '../../../../lib/misExportColumns';

const SHIPMENT_COLUMNS = [
  'id',
  'carrier',
  'length_cm',
  'width_cm',
  'height_cm',
  'consignment_no',
  'parent_consignment_no',
  'booking_reference',
  'client_id',
  'source_customer_name',
  'sender_name',
  'recipient_name',
  'recipient_contact_name',
  'recipient_contact_phone',
  'recipient_address',
  'content',
  'received_by',
  'booking_date',
  'booking_at',
  'destination_city',
  'destination_state',
  'destination_pincode',
  'shipment_type',
  'transport_mode',
  'pudo_service_type',
  'workspace_service_type',
  'booking_weight_kg',
  'tracking_weight_kg',
  'pieces',
  'current_status',
  'status_code',
  'status_description',
  'milestone',
  'tracking_event_at',
  'delivered_at',
  'expected_delivery_date',
  'revised_expected_delivery_date',
  'failed_reason',
  'delivery_remarks',
  'needs_review',
  'review_reason',
  'updated_at',
].join(', ');

export default withMisWorkspace(
  ['GET', 'POST'],
  async (req, res, { access, workspaceId, supabase }) => {
    if (req.method === 'POST') {
      const body = requireObject(req.body);

      if (!Array.isArray(body.shipmentIds) || body.shipmentIds.length < 1) {
        throw apiError(400, 'Choose at least one consignment.');
      }

      if (body.shipmentIds.length > 200) {
        throw apiError(400, 'A maximum of 200 consignments can be reassigned at once.');
      }

      const shipmentIds = [
        ...new Set(
          body.shipmentIds.map((id) =>
            requireUuid(id, 'Consignment')
          )
        ),
      ];

      const clientId = requireUuid(body.clientId, 'Destination client');
      const reason = typeof body.reason === 'string'
        ? body.reason.trim()
        : '';

      if (reason.length < 3 || reason.length > 500) {
        throw apiError(400, 'Enter a correction reason between 3 and 500 characters.');
      }

      if (typeof body.updateAlias !== 'boolean') {
        throw apiError(400, 'Choose whether to update the customer mapping.');
      }

      const { data, error } = await supabase.rpc(
        'reassign_mis_shipments',
        {
          p_workspace_id: workspaceId,
          p_shipment_ids: shipmentIds,
          p_client_id: clientId,
          p_reason: reason,
          p_performed_by: access.user.id,
          p_update_alias: body.updateAlias,
        }
      );

      if (error) {
        if (error.message?.includes('issued invoice')) {
          throw apiError(409, error.message);
        }
        if (
          error.message?.includes('not found') ||
          error.message?.includes('required') ||
          error.message?.includes('Choose') ||
          error.message?.includes('correction reason')
        ) {
          throw apiError(400, error.message);
        }
        throw error;
      }

      return res.status(200).json({
        reassignment: data,
      });
    }

    const clientId = queryString(
      req.query.clientId,
      'Client ID'
    );

    if (clientId) {
      requireUuid(clientId, 'Client ID');
    }

    const from = optionalDate(
      req.query.from,
      'Start date'
    );

    const to = optionalDate(
      req.query.to,
      'End date'
    );

    if (from && to && from > to) {
      throw apiError(
        400,
        'Start date must not be after end date.'
      );
    }

    const search = queryString(req.query.q, 'Search');

    if (search.length > 80) {
      throw apiError(
        400,
        'Consignment search must not exceed 80 characters.'
      );
    }

    const content = queryString(
      req.query.content,
      'Content'
    );

    if (content.length > 2000) {
      throw apiError(400, 'Content search is too long.');
    }

    const status = queryString(
      req.query.status,
      'Status'
    );

    if (status.length > 100) {
      throw apiError(400, 'Status is too long.');
    }

    const deliveryStatus =
      queryString(req.query.deliveryStatus, 'Delivery status') ||
      'all';

    if (
      !['all', 'delivered', 'not-delivered'].includes(
        deliveryStatus
      )
    ) {
      throw apiError(
        400,
        'Delivery status must be all, delivered, or not-delivered.'
      );
    }

    const courier = queryString(req.query.courier, 'Courier') || 'all';

    if (!['all', 'DTDC', 'INDIA_POST', 'BLUE_DART'].includes(courier)) {
      throw apiError(400, 'Courier is invalid.');
    }

    const sortKey =
      queryString(req.query.sortBy, 'Sort field') ||
      'bookingDate';
    const sortColumn = MIS_EXPORT_COLUMNS.find(
      (column) =>
        column.key === sortKey && column.sortable !== false
    );

    if (!sortColumn) {
      throw apiError(400, 'Sort field is invalid.');
    }

    const sortDirection =
      queryString(req.query.sortDirection, 'Sort direction') ||
      'desc';

    if (!['asc', 'desc'].includes(sortDirection)) {
      throw apiError(
        400,
        'Sort direction must be asc or desc.'
      );
    }

    const includeChildrenValue = queryString(
      req.query.includeChildren,
      'Include children'
    );

    if (
      includeChildrenValue &&
      !['true', 'false'].includes(includeChildrenValue)
    ) {
      throw apiError(
        400,
        'includeChildren must be true or false.'
      );
    }

    const includeChildren =
      includeChildrenValue === 'true';

    const page = positiveInteger(
      req.query.page,
      'Page',
      1,
      100000
    );

    const pageSize = positiveInteger(
      req.query.pageSize,
      'Page size',
      50,
      200
    );

    const offset = (page - 1) * pageSize;

    let client = null;

    if (clientId) {
      const {
        data,
        error,
      } = await supabase
        .from('mis_clients')
        .select('id, name')
        .eq('workspace_id', workspaceId)
        .eq('id', clientId)
        .maybeSingle();

      if (error) throw error;

      if (!data) {
        throw apiError(
          404,
          'Client not found in your workspace.'
        );
      }

      client = data;
    }

    let query = supabase
      .from('mis_shipments')
      .select(SHIPMENT_COLUMNS, { count: 'exact' })
      .eq('workspace_id', workspaceId);

    if (clientId) {
      query = query.eq('client_id', clientId);
    }

    if (courier !== 'all') {
      query = query.eq('carrier', courier);
    }

    if (from) {
      query = query.gte('booking_date', from);
    }

    if (to) {
      query = query.lte('booking_date', to);
    }

    if (status) {
      query = query.eq('current_status', status);
    }

    if (deliveryStatus === 'delivered') {
      query = query.eq('current_status', 'Delivered');
    } else if (deliveryStatus === 'not-delivered') {
      query = query.or(
        'current_status.neq.Delivered,current_status.is.null'
      );
    }

    if (search) {
      query = query.ilike(
        'consignment_no',
        containsPattern(search)
      );
    }

    if (content) {
      query = query.ilike(
        'content',
        containsPattern(content)
      );
    }

    /*
     * Parent shipments only by default.
     *
     * Child records remain in the database for package-level
     * reporting. We do not assume that their statuses can
     * simply be added together.
     */
    if (!includeChildren) {
      query = query.is('parent_consignment_no', null);
    }

    query = query.order(sortColumn.source, {
        ascending: sortDirection === 'asc',
        nullsFirst: false,
      });

    if (sortColumn.source !== 'consignment_no') {
      query = query.order('consignment_no', {
        ascending: true,
      });
    }

    const { data, count, error } = await query
      .order('id', { ascending: true })
      .range(offset, offset + pageSize - 1);

    if (error) throw error;

    const rows = data || [];

    /*
     * Resolve client display names without relying on a
     * guessed Supabase relationship name.
     */
    const clientNames = new Map();

    if (client) {
      clientNames.set(client.id, client.name);
    }

    const missingClientIds = [
      ...new Set(
        rows
          .map((row) => row.client_id)
          .filter(
            (id) => id && !clientNames.has(id)
          )
      ),
    ];

    if (missingClientIds.length) {
      const {
        data: clients,
        error: clientsError,
      } = await supabase
        .from('mis_clients')
        .select('id, name')
        .eq('workspace_id', workspaceId)
        .in('id', missingClientIds);

      if (clientsError) throw clientsError;

      (clients || []).forEach((item) => {
        clientNames.set(item.id, item.name);
      });
    }

    return res.status(200).json({
      client,

      shipments: rows.map((row) => ({
        id: row.id,

        carrier: row.carrier,
        lengthCm: row.length_cm,
        widthCm: row.width_cm,
        heightCm: row.height_cm,
        consignmentNo: row.consignment_no,
        parentConsignmentNo: row.parent_consignment_no,

        bookingReference: row.booking_reference,
        bookingDate: row.booking_date,

        clientId: row.client_id,
        clientName:
          clientNames.get(row.client_id) || null,

        sourceCustomerName: row.source_customer_name,
        senderName: row.sender_name,

        recipientName: row.recipient_name,
        contactName: row.recipient_contact_name,
        recipientPhone: row.recipient_contact_phone,
        recipientAddress: row.recipient_address,
        content: row.content,
        receivedBy: row.received_by,
        expectedDeliveryDate: row.expected_delivery_date,
        revisedExpectedDeliveryDate:
          row.revised_expected_delivery_date,
        failedReason: row.failed_reason,
        deliveryRemarks: row.delivery_remarks,
        pieces: row.pieces,
        shipmentType: row.shipment_type,
        transportMode: row.transport_mode,
        pudoServiceType: row.pudo_service_type,
        workspaceServiceType: row.workspace_service_type,
        bookingWeightKg: row.booking_weight_kg,
        trackingWeightKg: row.tracking_weight_kg,

        destinationLocation: row.destination_city,
        destinationState: row.destination_state,
        pincode: row.destination_pincode,

        status: row.current_status,
        statusCode: row.status_code,
        statusDescription: row.status_description,
        milestone: row.milestone,

        trackingEventAt: row.tracking_event_at,
        deliveredAt: row.delivered_at,

        needsReview: row.needs_review,
        reviewReason: row.review_reason,

        updatedAt: row.updated_at,
      })),

      pagination: {
        page,
        pageSize,
        total: count || 0,
        totalPages: Math.ceil(
          (count || 0) / pageSize
        ),
      },
    });
  }
);