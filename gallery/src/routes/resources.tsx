import { createFileRoute } from '@tanstack/react-router';
import { GalleryResources, type ResourceCatalog } from '../../shared/resources/GalleryResources';
import catalog from '../../shared/resources/catalog.generated.json';
import { GalleryPage } from '../GalleryPage';

export const Route = createFileRoute('/resources')({
  head: () => ({ meta: [{ title: 'Resources · Katakit' }] }),
  component: () => (
    <GalleryPage resourcesPage={<GalleryResources catalog={catalog as ResourceCatalog} />} />
  ),
});
