import { handleBusinessRecordItem } from '../../../lib/businessRecordsApi';

export default async function handler(req, res) {
  return handleBusinessRecordItem(req, res, 'sender');
}
