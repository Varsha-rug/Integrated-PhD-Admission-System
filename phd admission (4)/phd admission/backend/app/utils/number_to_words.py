def number_to_words(amount: float) -> str:
    """
    Converts a numeric amount into Indian Currency Words.
    Example: 2000.0 -> "Two Thousand Rupees and Zero Paise Only"
    """
    try:
        amount = round(amount, 2)
        rupees = int(amount)
        paise = int(round((amount - rupees) * 100))

        units = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten",
                 "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"]
        tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"]

        def _convert_below_thousand(n: int) -> str:
            if n == 0:
                return ""
            elif n < 20:
                return units[n]
            elif n < 100:
                return tens[n // 10] + (" " + units[n % 10] if n % 10 != 0 else "")
            else:
                return units[n // 100] + " Hundred" + (" " + _convert_below_thousand(n % 100) if n % 100 != 0 else "")

        def _convert_number(n: int) -> str:
            if n == 0:
                return "Zero"
            
            parts = []
            if n >= 10000000: # Crore
                crore = n // 10000000
                parts.append(_convert_number(crore) + " Crore")
                n %= 10000000
            if n >= 100000: # Lakh
                lakh = n // 100000
                parts.append(_convert_below_thousand(lakh) + " Lakh")
                n %= 100000
            if n >= 1000: # Thousand
                thousand = n // 1000
                parts.append(_convert_below_thousand(thousand) + " Thousand")
                n %= 1000
            if n > 0:
                parts.append(_convert_below_thousand(n))
                
            return " ".join(parts)

        rupees_str = _convert_number(rupees) if rupees > 0 else "Zero"
        paise_str = _convert_number(paise) if paise > 0 else "Zero"

        return f"{rupees_str} Rupees and {paise_str} Paise Only"
    except Exception:
        return f"{amount:.2f} Rupees Only"
