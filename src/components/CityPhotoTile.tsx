import React from 'react';
import type { CityPhotoSpec } from '../game/types';

interface CityPhotoTileProps {
  photo: CityPhotoSpec;
  className?: string;
  children?: React.ReactNode;
}

/**
 * Renders one quadrant of a 2x2 seamless city photo atlas cleanly with a slight
 * 208% inset zoom so zero seam edge ever appears on any viewport ratio.
 */
export const CityPhotoTile: React.FC<CityPhotoTileProps> = ({
  photo,
  className = '',
  children,
}) => {
  const posX = photo.col === 0 ? '2%' : '98%';
  const posY = photo.row === 0 ? '2%' : '98%';

  const isAbsolute = className.includes('absolute');

  return (
    <div
      className={`${isAbsolute ? '' : 'relative '}overflow-hidden bg-slate-900 ${className}`}
      style={{
        backgroundImage: `url(${photo.atlas})`,
        backgroundSize: '208% 208%',
        backgroundPosition: `${posX} ${posY}`,
        backgroundRepeat: 'no-repeat',
      }}
    >
      {children}
    </div>
  );
};
