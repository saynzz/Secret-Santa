import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { MyDeliveryCard } from '../components/Delivery';
import { BackLink } from '../components/ui';

export function DeliveryPage() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  return (
    <div className="space-y-4">
      <BackLink to={`/groups/${id}`} />
      <div>
        <h1 className="page-title">{t('delivery.pageTitle')}</h1>
        <p className="page-sub">{t('delivery.pageSub')}</p>
      </div>
      <MyDeliveryCard groupId={id} />
    </div>
  );
}
