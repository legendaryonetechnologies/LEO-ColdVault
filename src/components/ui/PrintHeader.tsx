import React, { useState } from 'react';
import { Snowflake } from 'lucide-react';
import { useColdVaultStore } from '../../store/useColdVaultStore';
import { LEO_LOGO_URL } from '../../utils/format';

interface PrintHeaderProps {
  documentTitle: string;
  referenceCode?: string;
}

export const PrintHeader: React.FC<PrintHeaderProps> = ({ documentTitle, referenceCode }) => {
  const settings = useColdVaultStore((s) => s.settings);
  const [imgErr, setImgErr] = useState(false);

  return (
    <div className="print-only mb-6 border-b-2 border-ice-700 pb-4">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          {!imgErr ? (
            <img
              src={LEO_LOGO_URL}
              alt="Legendary One"
              className="h-10 w-10 object-contain"
              onError={() => setImgErr(true)}
            />
          ) : (
            <Snowflake className="h-8 w-8 text-ice-700" />
          )}
          <div>
            <div className="text-lg font-bold text-slate-900">{settings.companyName}</div>
            <div className="text-xs text-slate-600">
              {settings.address}, {settings.city}, {settings.state} - {settings.pincode}
            </div>
            <div className="text-xs text-slate-600">
              {settings.phone} • {settings.email} • GST: {settings.gstDemo}
            </div>
          </div>
        </div>
        <div className="text-right">
          <div className="text-sm font-bold uppercase tracking-wider text-ice-800">
            {documentTitle}
          </div>
          {referenceCode && (
            <div className="font-mono text-sm font-semibold text-slate-800">{referenceCode}</div>
          )}
          <div className="mt-1 text-[10px] text-slate-500">
            LEO ColdVault • Powered by Legendary One
          </div>
        </div>
      </div>
    </div>
  );
};
