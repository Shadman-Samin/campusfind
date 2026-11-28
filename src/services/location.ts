import { requireCapability, type AuthenticatedUser } from "../domain/authorization";

type PrivateLocationItem = {
  id: string;
  userId: string;
  zone: string;
  privateLocationDetail: string;
  locationDetail: string;
};

export function privateLocation(item: PrivateLocationItem, viewer: AuthenticatedUser | null) {
  requireCapability(viewer, "report.readPrivate", { ownerId: item.userId });
  return {
    id: item.id,
    zone: item.zone,
    locationDetail: item.privateLocationDetail || item.locationDetail,
  };
}
