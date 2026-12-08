export interface LeaseTemplateVariables {
  tenant_name: string;
  company_name?: string;
  property_name: string;
  property_address: string;
  suite_number: string;
  lease_type: string;
  monthly_rent: number;
  cam_monthly: number;
  security_deposit: number;
  lease_start: string;
  lease_end: string;
  rent_increase_pct: number;
  next_rent_increase_date: string;
}

export function renderLeaseTemplate(templateText: string, vars: LeaseTemplateVariables): string {
  const totalMonthly = (Number(vars.monthly_rent) || 0) + (Number(vars.cam_monthly) || 0);
  const replacements: Record<string, string> = {
    '{{tenant_name}}': vars.tenant_name || '—',
    '{{company_name}}': vars.company_name || vars.tenant_name || '—',
    '{{property_name}}': vars.property_name || '—',
    '{{property_address}}': vars.property_address || '—',
    '{{suite_number}}': vars.suite_number || '—',
    '{{lease_type}}': vars.lease_type || 'Commercial',
    '{{monthly_rent}}': Number(vars.monthly_rent || 0).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }),
    '{{cam_monthly}}': Number(vars.cam_monthly || 0).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }),
    '{{total_monthly}}': totalMonthly.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }),
    '{{security_deposit}}': Number(vars.security_deposit || 0).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }),
    '{{lease_start}}': vars.lease_start || '—',
    '{{lease_end}}': vars.lease_end || '—',
    '{{rent_increase_pct}}': String(Number(vars.rent_increase_pct ?? 3).toFixed(1)),
    '{{next_rent_increase_date}}': vars.next_rent_increase_date || '—',
  };

  let output = templateText;
  for (const [token, value] of Object.entries(replacements)) {
    output = output.split(token).join(value);
  }
  return output;
}
