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
      }}
    >
      {imageCourante?.url ? (
        <img src={imageCourante.url} alt={alt} width={size} height={size} style={{ objectFit: 'contain' }} />
      ) : imageCourante?.erreur ? (
        <span role="img" aria-label={`${alt} indisponible`} className="text-center text-xs text-slate-500">
          Image QR indisponible
        </span>
      ) : (
        <span role="status" className="text-xs text-slate-500">
          Chargement…
        </span>
      )}
    </div>
  );
}
