import { handleDocumentItem } from '../../../lib/documentApi';

export default function handler(req, res) {
  return handleDocumentItem(req, res, 'weight_sheet');
}
