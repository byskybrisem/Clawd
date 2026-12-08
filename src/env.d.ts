// Derleme anında (Metro) EXPO_PUBLIC_* değişkenleri koda gömülür; CI'da GitHub Secrets'tan gelir.
declare const process: { env: { [key: string]: string | undefined } };
