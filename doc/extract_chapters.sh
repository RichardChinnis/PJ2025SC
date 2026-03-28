#!/bin/bash
# Extract chapter text from the Project 2025 PDF using pdftotext.
# Usage: cd doc && bash extract_chapters.sh
BASE="$(cd "$(dirname "$0")" && pwd)"
PDF="$BASE/2025_MandateForLeadership_FULL.pdf"
OFFSET=32

extract() {
  local folder="$1" file="$2" first="$3" last="$4"
  pdftotext -f $((first + OFFSET)) -l $((last + OFFSET)) "$PDF" "$BASE/$folder/$file"
  lines=$(wc -l < "$BASE/$folder/$file")
  echo "  $folder/$file — pages $first-$last — $lines lines"
}

echo "Extracting chapters from PDF (offset=$OFFSET)..."

extract "CH01_White_House_Office" "CHAPTER_01_SOURCE.txt" 23 42
extract "CH02_Executive_Office_of_the_President" "CHAPTER_02_SOURCE.txt" 43 68
extract "CH03_Central_Personnel_Agencies" "CHAPTER_03_SOURCE.txt" 69 86
extract "CH04_Department_of_Defense" "CHAPTER_04_SOURCE.txt" 91 132
extract "CH05_Department_of_Homeland_Security" "CHAPTER_05_SOURCE.txt" 133 170
extract "CH06_Department_of_State" "CHAPTER_06_SOURCE.txt" 171 200
extract "CH07_Intelligence_Community" "CHAPTER_07_SOURCE.txt" 201 234
extract "CH08_Media_Agencies" "CHAPTER_08_SOURCE.txt" 235 252
extract "CH09_Agency_for_International_Development" "CHAPTER_09_SOURCE.txt" 253 282
extract "CH10_Department_of_Agriculture" "CHAPTER_10_SOURCE.txt" 289 318
extract "CH11_Department_of_Education" "CHAPTER_11_SOURCE.txt" 319 362
extract "CH12_Department_of_Energy" "CHAPTER_12_SOURCE.txt" 363 416
extract "CH13_Environmental_Protection_Agency" "CHAPTER_13_SOURCE.txt" 417 448
extract "CH14_Department_of_Health_and_Human_Services" "CHAPTER_14_SOURCE.txt" 449 502
extract "CH15_Department_of_Housing_and_Urban_Development" "CHAPTER_15_SOURCE.txt" 503 516
extract "CH16_Department_of_the_Interior" "CHAPTER_16_SOURCE.txt" 517 544
extract "CH17_Department_of_Justice" "CHAPTER_17_SOURCE.txt" 545 580
extract "CH18_Department_of_Labor" "CHAPTER_18_SOURCE.txt" 581 618
extract "CH19_Department_of_Transportation" "CHAPTER_19_SOURCE.txt" 619 640
extract "CH20_Department_of_Veterans_Affairs" "CHAPTER_20_SOURCE.txt" 641 656
extract "CH21_Department_of_Commerce" "CHAPTER_21_SOURCE.txt" 663 690
extract "CH22_Department_of_the_Treasury" "CHAPTER_22_SOURCE.txt" 691 716
extract "CH23_Export_Import_Bank" "CHAPTER_23_SOURCE.txt" 717 730
extract "CH24_Federal_Reserve" "CHAPTER_24_SOURCE.txt" 731 744
extract "CH25_Small_Business_Administration" "CHAPTER_25_SOURCE.txt" 745 764
extract "CH26_Trade" "CHAPTER_26_SOURCE.txt" 765 828
extract "CH27_Financial_Regulatory_Agencies" "CHAPTER_27_SOURCE.txt" 829 844
extract "CH28_Federal_Communications_Commission" "CHAPTER_28_SOURCE.txt" 845 860
extract "CH29_Federal_Election_Commission" "CHAPTER_29_SOURCE.txt" 861 868
extract "CH30_Federal_Trade_Commission" "CHAPTER_30_SOURCE.txt" 869 882

echo ""
echo "Done. Verifying..."
find "$BASE"/CH* -name "CHAPTER_*_SOURCE.txt" | wc -l
