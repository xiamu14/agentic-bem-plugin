import React from 'react';

export interface ProfileBannerProps {
  name: string;
  role: string;
  status?: string;
  onEditProfile?: () => void;
}

export const ProfileBanner: React.FC<ProfileBannerProps> = ({
  name,
  role,
  status,
  onEditProfile,
}) => {
  return (
    <div className="demo-bem__profile-banner flex items-center justify-between p-4 border rounded">
      <div className="demo-bem__profile-banner__info">
        <div className="demo-bem__profile-banner__header flex items-center gap-2">
          <h3 className="demo-bem__profile-banner__name text-lg font-semibold">{name}</h3>
          {status && (
            <span className="demo-bem__profile-banner__status-badge px-2 py-0.5 text-xs font-medium rounded-full bg-green-100 text-green-800">
              {status}
            </span>
          )}
        </div>
        <p className="demo-bem__profile-banner__role text-sm text-gray-500">{role}</p>
      </div>
      <button
        type="button"
        onClick={onEditProfile}
        className="demo-bem__profile-banner__edit-button px-3 py-1.5 text-sm font-medium border rounded hover:bg-gray-50"
      >
        Edit Profile
      </button>
    </div>
  );
};
