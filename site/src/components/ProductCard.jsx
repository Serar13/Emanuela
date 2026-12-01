import { useApp } from '../context/AppContext';
import './ProductCard.css';

export default function ProductCard({ product }) {
  const { addToCart, t } = useApp();
  const isUnavailable = product.availability === 'unavailable';

  return (
    <article className={`product-card ${isUnavailable ? 'unavailable' : ''}`}>
      <div className="product-image-container">
        <img
          src={product.image}
          alt={product.name}
          className={`product-image ${/\/images\/craciun\/pachet-/.test(product.image || '') ? 'product-image--poster' : ''}`}
          loading="lazy"
        />
        {Number(product.oldPrice) > product.price && (
          <span className="product-sale-badge">-{Math.round((1 - product.price / Number(product.oldPrice)) * 100)}%</span>
        )}
        {product.weight && <span className="product-weight-badge">{product.weight}</span>}
        {isUnavailable && (
          <span className="product-unavailable-badge">{t('productUnavailable')}</span>
        )}
      </div>
      
      <div className="product-info">
        <div className="product-meta">
          <h3 className="product-name">{product.name}</h3>
        </div>
        
        <p className="product-desc">{product.description}</p>
        
        <div className="product-footer">
          <div className="product-price-container">
            {Number(product.oldPrice) > product.price && (
              <span className="product-old-price">{Number(product.oldPrice).toFixed(2)}</span>
            )}
            <span className={`product-price ${Number(product.oldPrice) > product.price ? 'on-sale' : ''}`}>{product.price.toFixed(2)}</span>
            <span className="product-currency">{t('productCurrency')}</span>
            <span className="product-unit">/ {product.unit}</span>
          </div>
          
          <button
            className="add-to-cart-btn"
            onClick={() => addToCart(product)}
            disabled={isUnavailable}
            aria-label={isUnavailable ? `${product.name} ${t('productUnavailableAria')}` : `${t('addToCart')} ${product.name}`}
          >
            {isUnavailable ? t('productUnavailable') : t('addToCart')}
          </button>
        </div>
      </div>
    </article>
  );
}
