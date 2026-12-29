import { createFileRoute } from '@tanstack/react-router';
import { GalleryResources, type ResourceCatalog } from '../../shared/resources/GalleryResources';
import catalog from '../../shared/resources/catalog.generated.json';
import { GalleryPage } from '../GalleryPage';

export const Route = createFileRoute('/sample-data')({
  head: () => ({ meta: [{ title: 'Sample data · Katakit' }] }),
  component: () => (
    <GalleryPage resourcesPage={<GalleryResources catalog={catalog as ResourceCatalog} />} />
  ),
});
