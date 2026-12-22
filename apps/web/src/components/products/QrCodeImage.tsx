import { useEffect, useState } from 'react';
import { qrcodesApi } from '../../services/qrcodes.api';

interface QrCodeImageProps {
  code: string;
  alt: string;
  size?: number;
}

interface QrCodeImageState {
  code: string;
  url: string | null;
  erreur: boolean;
}

export default function QrCodeImage({
  code,
  alt,
  size = 180,
}: QrCodeImageProps) {
  const [image, setImage] = useState<QrCodeImageState>({
    code,
    url: null,
    erreur: false,
  });

  useEffect(() => {
    let actif = true;
    let urlImage: string | null = null;

    qrcodesApi
      .obtenirImage(code)
      .then((image) => {
        if (!actif) return;
        urlImage = URL.createObjectURL(image);
        setImage({ code, url: urlImage, erreur: false });
      })
      .catch(() => {
        if (actif) setImage({ code, url: null, erreur: true });
      });

    return () => {
      actif = false;
      if (urlImage) URL.revokeObjectURL(urlImage);
    };
  }, [code]);

  const imageCourante = image.code === code ? image : null;

  return (
    <div
      style={{
        width: size,
        height: size,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        border: '1px solid #e2e8f0',
        borderRadius: 8,
        background: '#fff',
        overflow: 'hidden',
        color: '#64748b',
        fontSize: size < 100 ? 9 : 12,
        textAlign: 'center',
        lineHeight: 1.2,
      }}
    >
      {imageCourante?.url ? (
        <a href={imageCourante.url} target="_blank" rel="noopener noreferrer" title="Ouvrir l’image dans un nouvel onglet">
          <img src={imageCourante.url} alt={alt} width={size} height={size} style={{ objectFit: 'contain', display: 'block' }} />
        </a>
      ) : imageCourante?.erreur ? (
        <span role="img" aria-label={`${alt} indisponible`} title="Image QR indisponible">
          {size < 100 ? 'Indispo.' : 'Image QR indisponible'}
        </span>
      ) : (
        <span role="status" aria-label="Chargement">
          {size < 100 ? '…' : 'Chargement…'}
        </span>
      )}
    </div>
  );
}
