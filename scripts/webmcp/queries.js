// Ported from commerce-merchandising-mcp-server src/mcp_server/queries.py.
// Regenerate rather than hand-edit when the server queries change.

export const QUERIES = {
  productSearch: `query SearchQuery($phrase: String!, $current_page: Int, $page_size: Int, $filter: [SearchClauseInput!], $sort: [ProductSearchSortInput!], $context: QueryContextInput) {
  productSearch(phrase: $phrase, current_page: $current_page, page_size: $page_size, filter: $filter, sort: $sort, context: $context) {
    total_count
    suggestions
    related_terms
    page_info {
      current_page
      page_size
      total_pages
    }
    items {
      productView {
        description
        shortDescription
        name
        sku
        inStock
        url
        urlKey
        ... on SimpleProductView {
          price {
            final {
              amount {
                value
                currency
              }
            }
            regular {
              amount {
                value
                currency
              }
            }
          }
        }
        ... on ComplexProductView {
          options {
            id
            title
            required
            multi
            values {
              id
              title
              inStock
              ... on ProductViewOptionValueSwatch {
                  id
                  title
                  type
                  value
              }
            } 
          }
          priceRange {
            maximum {
              final {
                amount {
                  value
                  currency
                }
              }
              regular {
                amount {
                  value
                  currency
                }
              }
            }
            minimum {
              final {
                amount {
                  value
                  currency
                }
              }
              regular {
                amount {
                  value
                  currency
                }
              }
            }
          }
        }
        images(roles: []) {
          url
          label
          roles
        }
        attributes(roles: []) {
          label
          name
          roles
          value
        }
      }

      highlights {
        attribute
        value
        matched_words
      }
      
      applied_query_rule {
        rule_id
        rule_name
        action_type
      }
    }
  }
}
`,
  productData: `query ProductQuery($skus: [String!], $attributeRoles: [String!]) {
  products(skus: $skus) {
    __typename
    
    addToCartAllowed
    inStock
    lowStock
    description
    id
    metaDescription
    metaKeyword
    metaTitle
    name
    shortDescription
    sku
    externalId
    url
    urlKey
    
    attributes(roles: $attributeRoles) {
      label
      name
      roles
      value
    }
    
    images(roles: []) {
      label
      roles
      url
    }
    
    videos {
      preview {
        label
        roles
        url
      }
      url
      description
      title
    }
    
    inputOptions {
      id
      title
      required
      type
      markupAmount
      suffix
      sortOrder
      range {
        from
        to
      }
      imageSize {
        width
        height
      }
      fileExtensions
    }
    
    links(linkTypes: []) {
      linkTypes
      product {
        __typename
        id
        sku
        name
        url
        urlKey
      }
    }
    
    ... on SimpleProductView {
      price {
        final {
          adjustments {
            amount
            code
          }
          amount {
            currency
            value
          }
        }
        regular {
          adjustments {
            amount
            code
          }
          amount {
            currency
            value
          }
        }
        roles
      }
    }
    
    ... on ComplexProductView {
      options {
        id
        multi
        required
        title
        values {
          __typename
          id
          title
          inStock
          
          ... on ProductViewOptionValueProduct {
            isDefault
            quantity
            product {
              __typename
              id
              sku
              name
              shortDescription
              addToCartAllowed
              inStock
              lowStock
              url
              urlKey
              externalId
              description
              metaDescription
              metaKeyword
              metaTitle
              
              attributes(roles: $attributeRoles) {
                label
                name
                roles
                value
              }
              
              images(roles: []) {
                label
                roles
                url
              }
              
              videos {
                preview {
                  label
                  roles
                  url
                }
                url
                description
                title
              }
              
              price {
                final {
                  adjustments {
                    amount
                    code
                  }
                  amount {
                    currency
                    value
                  }
                }
                regular {
                  adjustments {
                    amount
                    code
                  }
                  amount {
                    currency
                    value
                  }
                }
                roles
              }
            }
          }
          
          ... on ProductViewOptionValueSwatch {
            id
            title
            type
            value
          }
        }
      }
      
      priceRange {
        maximum {
          final {
            adjustments {
              amount
              code
            }
            amount {
              currency
              value
            }
          }
          regular {
            adjustments {
              amount
              code
            }
            amount {
              currency
              value
            }
          }
          roles
        }
        minimum {
          final {
            adjustments {
              amount
              code
            }
            amount {
              currency
              value
            }
          }
          regular {
            adjustments {
              amount
              code
            }
            amount {
              currency
              value
            }
          }
          roles
        }
      }
    }
  }
}
`,
  productMiles: `query ProductMilesQuery($skus: [String!]) {
  products(filter: { sku: { in: $skus } }, pageSize: 1, currentPage: 1) {
    items {
      sku
      custom_attributes {
        miles_point_excl_tax
        miles_point_incl_tax
      }
      price_range {
        minimum_price {
          final_price_excluding_tax {
            value
            currency
          }
          final_price_including_tax {
            value
            currency
          }
        }
      }
    }
  }
}
`,
  productsMiles: `query ProductsMilesQuery($skus: [String!], $pageSize: Int) {
  products(filter: { sku: { in: $skus } }, pageSize: $pageSize, currentPage: 1) {
    items {
      sku
      ...MilesFields
      ... on ConfigurableProduct {
        variants {
          product {
            sku
            ...MilesFields
          }
        }
      }
    }
  }
}

fragment MilesFields on ProductInterface {
  custom_attributes {
    miles_point_excl_tax
    miles_point_incl_tax
  }
  price_range {
    minimum_price {
      final_price_excluding_tax {
        value
        currency
      }
      final_price_including_tax {
        value
        currency
      }
    }
  }
}
`,
  categoryData: `query CategoryQuery($ids: [String!]) {
    categories(ids: $ids, roles:["active"], subtree: {depth: 3, startLevel: 1}) {
        id
        name
        roles
        level
        children
    }
}
`,
  productVariants: `query VariantsQuery($sku: String!, $optionIds: [String!], $pageSize: Int, $cursor: String) {
  variants(sku: $sku, optionIds: $optionIds, pageSize: $pageSize, cursor: $cursor) {
    variants {
      selections
      product {
        __typename
        
        addToCartAllowed
        inStock
        lowStock
        description
        id
        metaDescription
        metaKeyword
        metaTitle
        name
        shortDescription
        sku
        externalId
        url
        urlKey
        
        attributes(roles: []) {
          label
          name
          roles
          value
        }
        
        images(roles: []) {
          label
          roles
          url
        }
        
        videos {
          preview {
            label
            roles
            url
          }
          url
          description
          title
        }
        
        inputOptions {
          id
          title
          required
          type
          markupAmount
          suffix
          sortOrder
          range {
            from
            to
          }
          imageSize {
            width
            height
          }
          fileExtensions
        }
        
        links(linkTypes: []) {
          linkTypes
          product {
            __typename
            id
            sku
            name
            url
            urlKey
          }
        }
        
        ... on SimpleProductView {
          price {
            final {
              adjustments {
                amount
                code
              }
              amount {
                currency
                value
              }
            }
            regular {
              adjustments {
                amount
                code
              }
              amount {
                currency
                value
              }
            }
            roles
          }
        }
      }
    }
    cursor
  }
}
`,
  productVariantsSummary: `query VariantsSummaryQuery($sku: String!, $optionIds: [String!], $pageSize: Int, $cursor: String) {
  variants(sku: $sku, optionIds: $optionIds, pageSize: $pageSize, cursor: $cursor) {
    variants {
      selections
      product {
        __typename
        sku
        name
        inStock
        lowStock
        addToCartAllowed
        url
        urlKey
        attributes(roles: []) {
          label
          name
          roles
          value
        }
        images(roles: []) {
          label
          roles
          url
        }
        ... on SimpleProductView {
          price {
            final {
              amount {
                currency
                value
              }
            }
            regular {
              amount {
                currency
                value
              }
            }
          }
        }
      }
    }
    cursor
  }
}
`,
  createGuestCart: `mutation CreateGuestCart {
  createGuestCart {
    cart {
      id
    }
  }
}
`,
  addProductsToCart: `mutation AddProductsToCart($cartId: String!, $cartItems: [CartItemInput!]!) {
  addProductsToCart(cartId: $cartId, cartItems: $cartItems) {
    cart {
      id
      prices {
        subtotal_excluding_tax {
          value
          currency
        }
        grand_total {
          value
          currency
        }
      }
      itemsV2 {
        items {
          uid
          quantity
          is_available
          errors {
            code
            message
          }
          product {
            name
            sku
            image {
              url
            }
          }
          prices {
            price {
              value
              currency
            }
          }
        }
      }
    }
    user_errors {
      code
      message
    }
  }
}
`,
  getCart: `query GetCart($cartId: String!) {
  cart(cart_id: $cartId) {
    id
    email
    shipping_addresses {
      firstname
      lastname
      company
      street
      city
      region {
        code
        label
      }
      postcode
      country {
        code
        label
      }
      telephone
      available_shipping_methods {
        carrier_code
        method_code
        carrier_title
        method_title
        amount {
          value
          currency
        }
        available
        error_message
      }
      selected_shipping_method {
        carrier_code
        method_code
        carrier_title
        method_title
        amount {
          value
          currency
        }
      }
    }
    billing_address {
      firstname
      lastname
      company
      street
      city
      region {
        code
        label
      }
      postcode
      country {
        code
        label
      }
      telephone
    }
    selected_payment_method {
      code
      title
    }
    prices {
      subtotal_excluding_tax {
        value
        currency
      }
      grand_total {
        value
        currency
      }
    }
    itemsV2 {
      items {
        uid
        quantity
        is_available
        errors {
          code
          message
        }
        product {
          sku
          name
          image {
            url
          }
        }
        prices {
          price {
            value
            currency
          }
        }
      }
    }
  }
}
`,
  removeProductsFromCart: `mutation RemoveProductsFromCart($cartId: String!, $cartItemUid: ID!) {
  removeItemFromCart(input: {cart_id: $cartId, cart_item_uid: $cartItemUid}){
    cart {
      id
      prices {
        grand_total {
          value
          currency
        }
      }
      itemsV2 {
        items {
          uid
          is_available
          errors {
            code
            message
          }
          product {
            name
            sku
            image {
              url
            }
          }
          prices {
            price {
              value
              currency
            }
          }
        }
      }
    }
  }
}
`,
  updateCartItems: `mutation UpdateCartItems($cartId: String!, $cartItems: [CartItemUpdateInput!]!) {
  updateCartItems(input: {cart_id: $cartId, cart_items: $cartItems}) {
    cart {
      id
      prices {
        subtotal_excluding_tax {
          value
          currency
        }
        grand_total {
          value
          currency
        }
      }
      itemsV2 {
        items {
          uid
          quantity
          is_available
          errors {
            code
            message
          }
          product {
            name
            sku
            image {
              url
            }
          }
          prices {
            price {
              value
              currency
            }
          }
        }
      }
    }
  }
}
`,
  setGuestEmail: `mutation SetGuestEmailOnCart($cartId: String!, $email: String!) {
  setGuestEmailOnCart(input: { cart_id: $cartId, email: $email }) {
    cart {
      id
      email
    }
  }
}
`,
  setShippingAddress: `mutation SetShippingAddressesOnCart($cartId: String!, $shippingAddresses: [ShippingAddressInput!]!) {
  setShippingAddressesOnCart(input: { cart_id: $cartId, shipping_addresses: $shippingAddresses }) {
    cart {
      id
      shipping_addresses {
        firstname
        lastname
        company
        street
        city
        region {
          code
          label
        }
        postcode
        country {
          code
          label
        }
        telephone
        available_shipping_methods {
          carrier_code
          carrier_title
          method_code
          method_title
          amount {
            value
            currency
          }
        }
        selected_shipping_method {
          carrier_code
          method_code
          carrier_title
          method_title
          amount {
            value
            currency
          }
        }
      }
    }
  }
}
`,
  getAvailableShippingMethods: `query GetAvailableShippingMethods($cartId: String!) {
  cart(cart_id: $cartId) {
    id
    shipping_addresses {
      available_shipping_methods {
        carrier_code
        carrier_title
        method_code
        method_title
        amount {
          value
          currency
        }
        available
        error_message
        price_excl_tax {
          value
          currency
        }
        price_incl_tax {
          value
          currency
        }
      }
    }
  }
}
`,
  setShippingMethod: `mutation SetShippingMethodsOnCart($cartId: String!, $shippingMethods: [ShippingMethodInput!]!) {
  setShippingMethodsOnCart(input: { cart_id: $cartId, shipping_methods: $shippingMethods }) {
    cart {
      id
      shipping_addresses {
        selected_shipping_method {
          carrier_code
          method_code
          carrier_title
          method_title
          amount {
            value
            currency
          }
        }
      }
    }
  }
}
`,
  setBillingAddress: `mutation SetBillingAddressOnCart($cartId: String!, $billingAddress: BillingAddressInput!) {
  setBillingAddressOnCart(input: { cart_id: $cartId, billing_address: $billingAddress }) {
    cart {
      id
      billing_address {
        firstname
        lastname
        company
        street
        city
        region {
          code
          label
        }
        postcode
        country {
          code
          label
        }
        telephone
      }
    }
  }
}
`,
  getAvailablePaymentMethods: `query GetAvailablePaymentMethods($cartId: String!) {
  cart(cart_id: $cartId) {
    id
    available_payment_methods {
      code
      title
      is_deferred
    }
  }
}
`,
  setPaymentMethod: `mutation SetPaymentMethodOnCart($cartId: String!, $paymentMethod: PaymentMethodInput!) {
  setPaymentMethodOnCart(input: { cart_id: $cartId, payment_method: $paymentMethod }) {
    cart {
      id
      selected_payment_method {
        code
        title
      }
    }
  }
}
`,
  getPaymentSDK: `query GetPaymentSDK($location: PaymentLocation!) {
  getPaymentSDK(location: $location) {
    sdkParams {
      code
      params {
        name
        value
      }
    }
  }
}
`,
  getGooglePayMode: `query GetGooglePayMode($location: PaymentLocation!) {
  getPaymentConfig(location: $location) {
    google_pay {
      google_pay_mode
    }
  }
}
`,
  createPaymentOrder: `mutation CreatePaymentOrder($input: CreatePaymentOrderInput!) {
  createPaymentOrder(input: $input) {
    status
    mp_order_id
    id
    amount
    currency_code
  }
}
`,
  getPaymentOrder: `query GetPaymentOrder($cartId: String!, $id: String!) {
  getPaymentOrder(cartId: $cartId, id: $id) {
    id
    mp_order_id
    status
    payment_source_details {
      card {
        name
        last_digits
      }
    }
  }
}
`,
  placeOrder: `mutation PlaceOrder($cartId: String!) {
  placeOrder(input: { cart_id: $cartId }) {
    orderV2 {
      number
      token
    }
    errors {
      code
      message
    }
  }
}
`,
  guestOrder: `query GuestOrder($number: String!, $email: String!, $lastname: String!) {
  guestOrder(input: { number: $number, email: $email, lastname: $lastname }) {
    status
    order_date
    number
    token
    billing_address {
      firstname
      lastname
    }
    items {
      product_sku
    }
  }
}
`,
  guestOrderByToken: `query GuestOrderByToken($token: String!) {
  guestOrderByToken(input: { token: $token }) {
    id
    number
    token
    email
    status
    order_date
    carrier
    shipping_method
    billing_address {
      firstname
      lastname
    }
    shipping_address {
      firstname
      lastname
      company
      street
      city
      region
      region_id
      postcode
      country_code
      telephone
    }
    items {
      id
      product_name
      product_sku
      product_url_key
      product_type
      status
      product_sale_price { value currency }
      selected_options { label value }
      discounts { label amount { value currency } }
      quantity_ordered
      quantity_shipped
      quantity_invoiced
      quantity_canceled
      quantity_refunded
      quantity_returned
    }
    total {
      discounts { label amount { value currency } }
      total_tax { value currency }
      total_shipping { value currency }
      grand_total { value currency }
    }
    shipments {
      id
      number
      tracking { title carrier number }
      items {
        id
        order_item { id }
        product_sku
        quantity_shipped
      }
      comments { timestamp message }
    }
    credit_memos {
      id
      number
      items {
        id
        order_item { id }
        product_sku
        quantity_refunded
      }
      total {
        subtotal { value currency }
        total_tax { value currency }
        total_shipping { value currency }
        adjustment { value currency }
        grand_total { value currency }
      }
      comments { timestamp message }
    }
  }
}
`,
  customerOrders: `query CustomerOrders($pageSize: Int!, $currentPage: Int!) {
  customer {
    orders(
      pageSize: $pageSize
      currentPage: $currentPage
      sort: { sort_field: CREATED_AT, sort_direction: DESC }
    ) {
      total_count
      page_info { current_page page_size total_pages }
      items {
        id
        number
        order_date
        status
        total { grand_total { value currency } }
        items {
          product_name
          product_sku
          quantity_ordered
        }
      }
    }
  }
}
`,
  customerOrderByNumber: `query CustomerOrderByNumber($number: String!) {
  customer {
    orders(filter: { number: { eq: $number } }, pageSize: 1, currentPage: 1) {
      total_count
      page_info { current_page page_size total_pages }
      items {
        id
        number
        status
        order_date
        carrier
        shipping_method
        billing_address {
          firstname
          lastname
        }
        shipping_address {
          firstname
          lastname
          company
          street
          city
          region
          region_id
          postcode
          country_code
          telephone
        }
        items {
          id
          product_name
          product_sku
          product_url_key
          product_type
          status
          product_sale_price { value currency }
          selected_options { label value }
          discounts { label amount { value currency } }
          quantity_ordered
          quantity_shipped
          quantity_invoiced
          quantity_canceled
          quantity_refunded
          quantity_returned
        }
        total {
          discounts { label amount { value currency } }
          total_tax { value currency }
          total_shipping { value currency }
          grand_total { value currency }
        }
        shipments {
          id
          number
          tracking { title carrier number }
          items {
            id
            order_item { id }
            product_sku
            quantity_shipped
          }
          comments { timestamp message }
        }
        credit_memos {
          id
          number
          items {
            id
            order_item { id }
            product_sku
            quantity_refunded
          }
          total {
            subtotal { value currency }
            total_tax { value currency }
            total_shipping { value currency }
            adjustment { value currency }
            grand_total { value currency }
          }
          comments { timestamp message }
        }
      }
    }
  }
}
`,
  productRecommendations: `query RecommendationsQuery($currentSku: String!, $pageType: PageType!) {
  recommendations(currentSku: $currentSku, pageType: $pageType) {
    totalResults
    results {
      unitId
      unitName
      totalProducts
      pageType
      typeId
      storefrontLabel
      displayOrder
      productsView {
        sku
        name
        queryType
        visibility
        ... on SimpleProductView {
          price {
            final {
              amount {
                value
              }
            }
          }
        }
        ... on ComplexProductView {
          priceRange {
            maximum {
              final {
                amount {
                  value
                }
              }
            }
          }
        }
      }
    }
  }
}
`,
  facetsSearch: `query FacetsSearchQuery($phrase: String!, $filter: [SearchClauseInput!]) {
  productSearch(phrase: $phrase, filter: $filter) {
    total_count

    facets {
      title
      attribute
      type
      buckets {
        __typename
        title

        ... on RangeBucket {
          count
          from
          to
        }

        ... on ScalarBucket {
          count
          id
        }

        ... on CategoryView {
          count
          id
          path
        }

        ... on StatsBucket {
          min
          max
        }
      }
    }
  }
}
`,
  productSearchWithFacets: `query SearchWithFacetsQuery($phrase: String!, $current_page: Int, $page_size: Int, $filter: [SearchClauseInput!], $sort: [ProductSearchSortInput!], $context: QueryContextInput) {
  productSearch(phrase: $phrase, current_page: $current_page, page_size: $page_size, filter: $filter, sort: $sort, context: $context) {
    total_count

    facets {
      title
      attribute
      type
      buckets {
        __typename
        title

        ... on RangeBucket {
          count
          from
          to
        }

        ... on ScalarBucket {
          count
          id
        }

        ... on CategoryView {
          count
          id
          path
        }

        ... on StatsBucket {
          min
          max
        }
      }
    }
    suggestions
    related_terms
    page_info {
      current_page
      page_size
      total_pages
    }
    items {
      productView {
        description
        shortDescription
        name
        sku
        inStock
        url
        urlKey
        ... on SimpleProductView {
          price {
            final {
              amount {
                value
                currency
              }
            }
            regular {
              amount {
                value
                currency
              }
            }
          }
        }
        ... on ComplexProductView {
          options {
            id
            title
            required
            multi
            values {
              id
              title
              inStock
              ... on ProductViewOptionValueSwatch {
                  id
                  title
                  type
                  value
              }
            } 
          }
          priceRange {
            maximum {
              final {
                amount {
                  value
                  currency
                }
              }
              regular {
                amount {
                  value
                  currency
                }
              }
            }
            minimum {
              final {
                amount {
                  value
                  currency
                }
              }
              regular {
                amount {
                  value
                  currency
                }
              }
            }
          }
        }
        images(roles: []) {
          url
          label
          roles
        }
        attributes(roles: []) {
          label
          name
          roles
          value
        }
      }

      highlights {
        attribute
        value
        matched_words
      }
      
      applied_query_rule {
        rule_id
        rule_name
        action_type
      }
    }
  }
}
`,
  attributeMetadata: `query AttributeMetadataQuery {
  attributeMetadata {
    filterableInSearch {
      attribute
      label
      numeric
    }
  }
}
`,
};

export default QUERIES;
