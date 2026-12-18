import { format, utcFormat } from 'd3';

export const formatDate = utcFormat('%-d %b %Y');
export const formatMonth = utcFormat('%b %Y');
export const formatCount = format(',');
