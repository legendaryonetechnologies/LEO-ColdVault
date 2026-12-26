import React, { useState } from 'react';
import { Snowflake } from 'lucide-react';
import { LEO_LOGO_URL } from '../../utils/format';
import { cn } from '../../utils/cn';

interface BrandLogoProps {
  collapsed?: boolean;
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ collapsed = false, className }) => {
  const [imgError, setImgError] = useState(false);

  return (
    <div className={cn('flex items-center gap-2.5 min-w-0', className)}>
      <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-ice-200 bg-white shadow-sm dark:border-ice-800/70 dark:bg-slate-900">
        {!imgError ? (
          <img
            src={LEO_LOGO_URL}
            alt="Legendary One"
            className="h-7 w-7 object-contain"
            onError={() => setImgError(true)}
          />
        ) : (
          <Snowflake className="h-5 w-5 text-ice-600 dark:text-ice-400" />
        )}
      </div>
      {!collapsed && (
        <div className="min-w-0 leading-tight">
          <div className="truncate text-sm font-bold tracking-tight text-slate-900 dark:text-white">
            LEO <span className="text-ice-600 dark:text-ice-400">ColdVault</span>
          </div>
          <div className="truncate text-[10px] font-medium text-slate-500 dark:text-slate-400">
            Powered by Legendary One
          </div>
        </div>
      )}
    </div>
  );
};
