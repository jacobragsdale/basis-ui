The desks send us trades as CSV files with the columns CUSIP, Desk, Side, Face and Yield, the face and yield written
the way traders write them, such as 5mm and 4.25%. Add an Import trades page to the sidebar where a trader picks a
file and first sees every row, with what is wrong with any of them: a CUSIP whose check digit is wrong, a desk we
don't have, a face that doesn't read as an amount. Then book only the good rows through the API. Afterwards, tell
the trader how many trades were booked, and which rows the API refused and why.
