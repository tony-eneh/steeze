import { DOCUMENT } from '@angular/common';
import { Inject, Injectable } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { environment } from '../../environments/environment';

export interface PageSeo {
  /** The page's own title. "| Steeze" is added unless the brand is already in it. */
  title: string;
  description: string;
  /** Route path without a leading slash, used to build the canonical URL. */
  path: string;
  image?: string;
  /** Keep the page out of search results (pages reached from emails and payments). */
  noindex?: boolean;
  /** schema.org objects for this page, written into one ld+json script. */
  jsonLd?: object | object[];
}

const SITE_NAME = 'Steeze';
const DEFAULT_IMAGE = '/assets/og-cover.png';
const JSON_LD_ID = 'page-jsonld';

@Injectable({ providedIn: 'root' })
export class SeoService {
  constructor(
    private readonly title: Title,
    private readonly meta: Meta,
    @Inject(DOCUMENT) private readonly document: Document
  ) {}

  apply(seo: PageSeo): void {
    const url = this.absolute(seo.path);
    const image = this.absolute(seo.image ?? DEFAULT_IMAGE);
    const fullTitle = seo.title.includes(SITE_NAME)
      ? seo.title
      : `${seo.title} | ${SITE_NAME}`;

    this.title.setTitle(fullTitle);

    this.meta.updateTag({ name: 'description', content: seo.description });
    this.meta.updateTag({ property: 'og:title', content: fullTitle });
    this.meta.updateTag({
      property: 'og:description',
      content: seo.description
    });
    this.meta.updateTag({ property: 'og:type', content: 'website' });
    this.meta.updateTag({ property: 'og:url', content: url });
    this.meta.updateTag({ property: 'og:image', content: image });
    this.meta.updateTag({ property: 'og:site_name', content: SITE_NAME });
    this.meta.updateTag({
      name: 'twitter:card',
      content: 'summary_large_image'
    });
    this.meta.updateTag({ name: 'twitter:title', content: fullTitle });
    this.meta.updateTag({
      name: 'twitter:description',
      content: seo.description
    });
    this.meta.updateTag({ name: 'twitter:image', content: image });

    if (seo.noindex) {
      this.meta.updateTag({ name: 'robots', content: 'noindex' });
    } else {
      this.meta.removeTag("name='robots'");
    }

    this.setCanonical(url);
    this.setJsonLd(seo.jsonLd);
  }

  /** Absolute URL on this site for a path such as 'faq' or '/assets/x.png'. */
  url(path: string): string {
    return this.absolute(path);
  }

  /**
   * Page-specific structured data. Written while prerendering, so crawlers
   * see it in the HTML, and replaced (or removed) on client navigation.
   */
  private setJsonLd(data: PageSeo['jsonLd']): void {
    const head = this.document.head;
    head.querySelector(`script#${JSON_LD_ID}`)?.remove();
    if (!data) {
      return;
    }

    const script = this.document.createElement('script');
    script.setAttribute('type', 'application/ld+json');
    script.setAttribute('id', JSON_LD_ID);
    // Escape '<' so text in the data can never close the script element.
    script.textContent = JSON.stringify(data).replace(/</g, '\\u003c');
    head.appendChild(script);
  }

  private setCanonical(url: string): void {
    let link = this.document.head.querySelector<HTMLLinkElement>(
      'link[rel="canonical"]'
    );

    if (!link) {
      link = this.document.createElement('link');
      link.setAttribute('rel', 'canonical');
      this.document.head.appendChild(link);
    }

    link.setAttribute('href', url);
  }

  private absolute(pathOrUrl: string): string {
    if (pathOrUrl.startsWith('http')) {
      return pathOrUrl;
    }

    const base = environment.siteUrl.replace(/\/$/, '');
    const path = pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`;

    return path === '/' ? base : `${base}${path}`;
  }
}
